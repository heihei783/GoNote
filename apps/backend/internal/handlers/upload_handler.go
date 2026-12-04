package handlers

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"

	"gonote/config"
	"gonote/internal/apperr"
	"gonote/internal/middleware"
	"gonote/internal/services"
)

var allowedImageMIMEs = map[string]string{
	"image/jpeg": ".jpg",
	"image/png":  ".png",
	"image/webp": ".webp",
	"image/gif":  ".gif",
}

type UploadHandler struct {
	minioClient    *minio.Client
	bucket         string
	maxUploadBytes int64
	noteService    services.NoteServicer
	authService    services.AuthServicer
}

func NewUploadHandler(cfg *config.Config, noteService services.NoteServicer, authService services.AuthServicer) (*UploadHandler, error) {
	client, err := minio.New(cfg.MinIOEndpoint, &minio.Options{
		Creds:  credentials.NewStaticV4(cfg.MinIOAccessKey, cfg.MinIOSecretKey, ""),
		Secure: cfg.MinIOUseSSL,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create MinIO client: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	exists, err := client.BucketExists(ctx, cfg.MinIOBucket)
	if err != nil {
		return nil, fmt.Errorf("failed to check bucket: %w", err)
	}
	if !exists {
		if err := client.MakeBucket(ctx, cfg.MinIOBucket, minio.MakeBucketOptions{}); err != nil {
			return nil, fmt.Errorf("failed to create bucket: %w", err)
		}
	}

	return &UploadHandler{
		minioClient:    client,
		bucket:         cfg.MinIOBucket,
		maxUploadBytes: cfg.MaxUploadSizeMB * 1024 * 1024,
		noteService:    noteService,
		authService:    authService,
	}, nil
}

func (h *UploadHandler) UploadNoteImage(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	noteID, err := uuid.Parse(c.Param("note_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid note ID"})
		return
	}

	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, h.maxUploadBytes+1024)
	file, header, err := c.Request.FormFile("image")
	if err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": "Image exceeds maximum allowed size"})
			return
		}
		c.JSON(http.StatusBadRequest, gin.H{"error": "Image file required"})
		return
	}
	defer file.Close()

	objectName, imageURL, err := h.uploadImage(c.Request.Context(), file, header)
	if err != nil {
		respondError(c, err)
		return
	}

	image, err := h.noteService.AddImage(c.Request.Context(), noteID, userID, imageURL)
	if err != nil {
		_ = h.minioClient.RemoveObject(context.Background(), h.bucket, objectName, minio.RemoveObjectOptions{})
		respondError(c, err)
		return
	}

	c.JSON(http.StatusOK, image)
}

func (h *UploadHandler) UploadAvatar(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, h.maxUploadBytes+1024)
	file, header, err := c.Request.FormFile("avatar")
	if err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": "Avatar exceeds maximum allowed size"})
			return
		}
		c.JSON(http.StatusBadRequest, gin.H{"error": "Avatar file required"})
		return
	}
	defer file.Close()

	objectName, imageURL, err := h.uploadImage(c.Request.Context(), file, header)
	if err != nil {
		respondError(c, err)
		return
	}

	if err := h.authService.UpdateAvatar(c.Request.Context(), userID, imageURL); err != nil {
		_ = h.minioClient.RemoveObject(context.Background(), h.bucket, objectName, minio.RemoveObjectOptions{})
		respondError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"avatar_url": imageURL})
}

func (h *UploadHandler) uploadImage(ctx context.Context, file multipart.File, header *multipart.FileHeader) (string, string, error) {
	if header.Size > h.maxUploadBytes {
		return "", "", apperr.New(apperr.ErrInvalidInput, "file size exceeds limit")
	}

	sniff := make([]byte, 512)
	n, err := io.ReadFull(file, sniff)
	if err != nil && !errors.Is(err, io.EOF) && !errors.Is(err, io.ErrUnexpectedEOF) {
		return "", "", apperr.Wrap(apperr.ErrInvalidInput, "failed to read uploaded file", err)
	}

	contentType := http.DetectContentType(sniff[:n])
	ext, allowed := allowedImageMIMEs[contentType]
	if !allowed {
		return "", "", apperr.New(apperr.ErrInvalidInput, "unsupported image format; allowed: jpeg, png, webp, gif")
	}

	objectName := fmt.Sprintf("%d-%s%s", time.Now().UnixNano(), uuid.NewString()[:8], ext)
	reader := io.MultiReader(bytes.NewReader(sniff[:n]), file)

	_, err = h.minioClient.PutObject(
		ctx,
		h.bucket,
		objectName,
		reader,
		header.Size,
		minio.PutObjectOptions{ContentType: contentType},
	)
	if err != nil {
		return "", "", apperr.Wrap(apperr.ErrInternal, "failed to upload image", err)
	}

	return objectName, fmt.Sprintf("/%s/%s", h.bucket, objectName), nil
}
