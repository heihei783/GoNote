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

type TagService struct {
	tagRepo repository.TagRepo
}

func NewTagService(tagRepo repository.TagRepo) *TagService {
	return &TagService{
		tagRepo: tagRepo,
	}
}

func (s *TagService) Create(ctx context.Context, userID uuid.UUID, req dto.CreateTagRequest) (*dto.TagResponse, error) {
	existing, err := s.tagRepo.FindByName(ctx, req.Name, userID)
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to check tag uniqueness", err)
	}
	if existing != nil {
		return nil, apperr.New(apperr.ErrConflict, "tag with this name already exists")
	}

	tag := &models.Tag{
		UserID: userID,
		Name:   req.Name,
		Color:  req.Color,
	}

	if err := s.tagRepo.Create(ctx, tag); err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to create tag", err)
	}

	return mapTagToDTO(tag), nil
}

func (s *TagService) GetAll(ctx context.Context, userID uuid.UUID) ([]dto.TagResponse, error) {
	tags, err := s.tagRepo.FindAllByUser(ctx, userID)
	if err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to get tags", err)
	}

	result := make([]dto.TagResponse, len(tags))
	for i := range tags {
		result[i] = *mapTagToDTO(&tags[i])
	}
	return result, nil
}

func (s *TagService) Delete(ctx context.Context, id, userID uuid.UUID) error {
	rows, err := s.tagRepo.Delete(ctx, id, userID)
	if err != nil {
		return apperr.Wrap(apperr.ErrInternal, "failed to delete tag", err)
	}
	if rows == 0 {
		return apperr.New(apperr.ErrNotFound, "tag not found")
	}
	return nil
}

func mapTagToDTO(tag *models.Tag) *dto.TagResponse {
	return &dto.TagResponse{
		ID:        tag.ID.String(),
		Name:      tag.Name,
		Color:     tag.Color,
		CreatedAt: tag.CreatedAt,
	}
}
