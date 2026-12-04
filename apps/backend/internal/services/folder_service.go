package services

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"gonote/internal/apperr"
	"gonote/internal/dto"
	"gonote/internal/models"
	"gonote/internal/repository"
)

type FolderService struct {
	folderRepo repository.FolderRepo
}

func NewFolderService(folderRepo repository.FolderRepo) *FolderService {
	return &FolderService{
		folderRepo: folderRepo,
	}
}

func (s *FolderService) Create(ctx context.Context, userID uuid.UUID, req dto.CreateFolderRequest) (*dto.FolderResponse, error) {
	folder := &models.Folder{
		UserID:      userID,
		Name:        req.Name,
		Description: req.Description,
		Icon:        req.Icon,
		Color:       req.Color,
	}

	if err := s.folderRepo.Create(ctx, folder); err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to create folder", err)
	}

	return mapFolderToDTO(folder, 0), nil
}

func (s *FolderService) GetAll(ctx context.Context, userID uuid.UUID) ([]dto.FolderResponse, error) {
	folders, err := s.folderRepo.FindAllByUserWithCounts(ctx, userID)
	if err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to get folders", err)
	}

	result := make([]dto.FolderResponse, len(folders))
	for i := range folders {
		result[i] = *mapFolderToDTO(&folders[i].Folder, folders[i].NoteCount)
	}
	return result, nil
}

func (s *FolderService) GetByID(ctx context.Context, id, userID uuid.UUID) (*dto.FolderResponse, error) {
	folder, err := s.folderRepo.FindByID(ctx, id, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, apperr.New(apperr.ErrNotFound, "folder not found")
		}
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to get folder", err)
	}

	noteCount, err := s.folderRepo.CountNotes(ctx, folder.ID)
	if err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to count folder notes", err)
	}
	return mapFolderToDTO(folder, noteCount), nil
}

func (s *FolderService) Update(ctx context.Context, id, userID uuid.UUID, req dto.UpdateFolderRequest) (*dto.FolderResponse, error) {
	folder, err := s.folderRepo.FindByID(ctx, id, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, apperr.New(apperr.ErrNotFound, "folder not found")
		}
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to get folder", err)
	}

	if req.Name != nil {
		folder.Name = *req.Name
	}
	if req.Description != nil {
		folder.Description = req.Description
	}
	if req.Icon != nil {
		folder.Icon = req.Icon
	}
	if req.Color != nil {
		folder.Color = req.Color
	}

	if err := s.folderRepo.Update(ctx, folder); err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to update folder", err)
	}

	noteCount, err := s.folderRepo.CountNotes(ctx, folder.ID)
	if err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to count folder notes", err)
	}
	return mapFolderToDTO(folder, noteCount), nil
}

func (s *FolderService) Delete(ctx context.Context, id, userID uuid.UUID) error {
	rows, err := s.folderRepo.Delete(ctx, id, userID)
	if err != nil {
		return apperr.Wrap(apperr.ErrInternal, "failed to delete folder", err)
	}
	if rows == 0 {
		return apperr.New(apperr.ErrNotFound, "folder not found")
	}
	return nil
}

func mapFolderToDTO(folder *models.Folder, noteCount int64) *dto.FolderResponse {
	return &dto.FolderResponse{
		ID:          folder.ID.String(),
		Name:        folder.Name,
		Description: folder.Description,
		Icon:        folder.Icon,
		Color:       folder.Color,
		NoteCount:   int(noteCount),
		CreatedAt:   folder.CreatedAt,
		UpdatedAt:   folder.UpdatedAt,
	}
}
