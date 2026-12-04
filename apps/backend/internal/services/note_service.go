package services

import (
	"context"
	"errors"
	"math"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"gonote/internal/apperr"
	"gonote/internal/dto"
	"gonote/internal/models"
	"gonote/internal/repository"
)

type NoteService struct {
	noteRepo   repository.NoteRepo
	tagRepo    repository.TagRepo
	folderRepo repository.FolderRepo
}

func NewNoteService(noteRepo repository.NoteRepo, tagRepo repository.TagRepo, folderRepo repository.FolderRepo) *NoteService {
	return &NoteService{
		noteRepo:   noteRepo,
		tagRepo:    tagRepo,
		folderRepo: folderRepo,
	}
}

func (s *NoteService) Create(ctx context.Context, userID uuid.UUID, req dto.CreateNoteRequest) (*dto.NoteResponse, error) {
	note := &models.Note{
		UserID:   userID,
		Title:    req.Title,
		Content:  req.Content,
		IsPinned: req.IsPinned,
	}

	if req.FolderID != nil && *req.FolderID != "" {
		folderUUID, err := uuid.Parse(*req.FolderID)
		if err != nil {
			return nil, apperr.New(apperr.ErrInvalidInput, "invalid folder_id")
		}
		if _, err := s.folderRepo.FindByID(ctx, folderUUID, userID); err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, apperr.New(apperr.ErrNotFound, "folder not found")
			}
			return nil, apperr.Wrap(apperr.ErrInternal, "failed to verify folder", err)
		}
		note.FolderID = &folderUUID
	}

	var tags []models.Tag
	if len(req.TagIDs) > 0 {
		var err error
		tags, err = s.resolveUserTags(ctx, req.TagIDs, userID)
		if err != nil {
			return nil, err
		}
	}

	if err := s.noteRepo.Create(ctx, note); err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to create note", err)
	}

	if len(tags) > 0 {
		if err := s.noteRepo.UpdateTags(ctx, note, tags); err != nil {
			return nil, apperr.Wrap(apperr.ErrInternal, "failed to attach tags", err)
		}
	}

	created, err := s.noteRepo.FindByID(ctx, note.ID, userID)
	if err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to load created note", err)
	}
	return mapNoteToDTO(created), nil
}

func (s *NoteService) GetAll(ctx context.Context, userID uuid.UUID, params dto.NoteQueryParams) (*dto.NotesListResponse, error) {
	if params.FolderID != "" {
		if _, err := uuid.Parse(params.FolderID); err != nil {
			return nil, apperr.New(apperr.ErrInvalidInput, "invalid folder_id filter")
		}
	}
	if params.TagID != "" {
		if _, err := uuid.Parse(params.TagID); err != nil {
			return nil, apperr.New(apperr.ErrInvalidInput, "invalid tag_id filter")
		}
	}

	if params.Page < 1 {
		params.Page = 1
	}
	if params.PageSize < 1 {
		params.PageSize = 10
	}
	if params.PageSize > 100 {
		params.PageSize = 100
	}

	notes, total, err := s.noteRepo.FindAllByUser(ctx, userID, params)
	if err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to get notes", err)
	}

	result := make([]dto.NoteResponse, len(notes))
	for i := range notes {
		result[i] = *mapNoteToDTO(&notes[i])
	}

	totalPages := int(math.Ceil(float64(total) / float64(params.PageSize)))

	return &dto.NotesListResponse{
		Notes:      result,
		Total:      total,
		Page:       params.Page,
		PageSize:   params.PageSize,
		TotalPages: totalPages,
	}, nil
}

func (s *NoteService) GetByID(ctx context.Context, id, userID uuid.UUID) (*dto.NoteResponse, error) {
	note, err := s.noteRepo.FindByID(ctx, id, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, apperr.New(apperr.ErrNotFound, "note not found")
		}
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to get note", err)
	}
	return mapNoteToDTO(note), nil
}

func (s *NoteService) Update(ctx context.Context, id, userID uuid.UUID, req dto.UpdateNoteRequest) (*dto.NoteResponse, error) {
	note, err := s.noteRepo.FindByID(ctx, id, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, apperr.New(apperr.ErrNotFound, "note not found")
		}
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to get note", err)
	}

	if req.Title != nil {
		note.Title = *req.Title
	}
	if req.Content != nil {
		note.Content = req.Content
	}
	if req.IsPinned != nil {
		note.IsPinned = *req.IsPinned
	}
	if req.FolderID != nil {
		if *req.FolderID == "" {
			note.FolderID = nil
		} else {
			folderUUID, err := uuid.Parse(*req.FolderID)
			if err != nil {
				return nil, apperr.New(apperr.ErrInvalidInput, "invalid folder_id")
			}
			if _, err := s.folderRepo.FindByID(ctx, folderUUID, userID); err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					return nil, apperr.New(apperr.ErrNotFound, "folder not found")
				}
				return nil, apperr.Wrap(apperr.ErrInternal, "failed to verify folder", err)
			}
			note.FolderID = &folderUUID
		}
	}

	var tags []models.Tag
	if req.TagIDs != nil {
		tags, err = s.resolveUserTags(ctx, req.TagIDs, userID)
		if err != nil {
			return nil, err
		}
	}

	if err := s.noteRepo.Update(ctx, note); err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to update note", err)
	}

	if req.TagIDs != nil {
		if err := s.noteRepo.UpdateTags(ctx, note, tags); err != nil {
			return nil, apperr.Wrap(apperr.ErrInternal, "failed to update tags", err)
		}
	}

	updated, err := s.noteRepo.FindByID(ctx, note.ID, userID)
	if err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to load updated note", err)
	}
	return mapNoteToDTO(updated), nil
}

func (s *NoteService) Delete(ctx context.Context, id, userID uuid.UUID) error {
	rows, err := s.noteRepo.Delete(ctx, id, userID)
	if err != nil {
		return apperr.Wrap(apperr.ErrInternal, "failed to delete note", err)
	}
	if rows == 0 {
		return apperr.New(apperr.ErrNotFound, "note not found")
	}
	return nil
}

func (s *NoteService) AddImage(ctx context.Context, noteID, userID uuid.UUID, imageURL string) (*dto.ImageResponse, error) {
	if _, err := s.noteRepo.FindByID(ctx, noteID, userID); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, apperr.New(apperr.ErrNotFound, "note not found")
		}
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to verify note", err)
	}

	image := &models.NoteImage{
		NoteID:   noteID,
		ImageURL: imageURL,
	}

	if err := s.noteRepo.AddImage(ctx, image); err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to add image", err)
	}

	return &dto.ImageResponse{
		ID:        image.ID.String(),
		ImageURL:  image.ImageURL,
		CreatedAt: image.CreatedAt,
	}, nil
}

func (s *NoteService) resolveUserTags(ctx context.Context, rawIDs []string, userID uuid.UUID) ([]models.Tag, error) {
	if len(rawIDs) == 0 {
		return nil, nil
	}
	tagUUIDs := make([]uuid.UUID, 0, len(rawIDs))
	for _, raw := range rawIDs {
		id, err := uuid.Parse(raw)
		if err != nil {
			return nil, apperr.New(apperr.ErrInvalidInput, "invalid tag_id")
		}
		tagUUIDs = append(tagUUIDs, id)
	}
	tags, err := s.tagRepo.FindByIDs(ctx, tagUUIDs, userID)
	if err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to load tags", err)
	}
	return tags, nil
}

func mapNoteToDTO(note *models.Note) *dto.NoteResponse {
	resp := &dto.NoteResponse{
		ID:        note.ID.String(),
		Title:     note.Title,
		Content:   note.Content,
		IsPinned:  note.IsPinned,
		CreatedAt: note.CreatedAt,
		UpdatedAt: note.UpdatedAt,
		Tags:      make([]dto.TagResponse, len(note.Tags)),
		Images:    make([]dto.ImageResponse, len(note.Images)),
	}

	if note.FolderID != nil {
		folderIDStr := note.FolderID.String()
		resp.FolderID = &folderIDStr
	}

	if note.Folder != nil {
		resp.Folder = &dto.FolderResponse{
			ID:          note.Folder.ID.String(),
			Name:        note.Folder.Name,
			Description: note.Folder.Description,
			Icon:        note.Folder.Icon,
			Color:       note.Folder.Color,
		}
	}

	for i, tag := range note.Tags {
		resp.Tags[i] = dto.TagResponse{
			ID:        tag.ID.String(),
			Name:      tag.Name,
			Color:     tag.Color,
			CreatedAt: tag.CreatedAt,
		}
	}

	for i, image := range note.Images {
		resp.Images[i] = dto.ImageResponse{
			ID:        image.ID.String(),
			ImageURL:  image.ImageURL,
			CreatedAt: image.CreatedAt,
		}
	}

	return resp
}
