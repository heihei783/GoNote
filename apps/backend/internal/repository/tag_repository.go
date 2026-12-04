package repository

import (
	"context"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"gonote/internal/models"
)

type TagRepository struct {
	db *gorm.DB
}

func NewTagRepository(db *gorm.DB) *TagRepository {
	return &TagRepository{db: db}
}

func (r *TagRepository) Create(ctx context.Context, tag *models.Tag) error {
	return r.db.WithContext(ctx).Create(tag).Error
}

func (r *TagRepository) FindAllByUser(ctx context.Context, userID uuid.UUID) ([]models.Tag, error) {
	var tags []models.Tag
	err := r.db.WithContext(ctx).Where("user_id = ?", userID).Order("name ASC").Find(&tags).Error
	return tags, err
}

func (r *TagRepository) FindByID(ctx context.Context, id, userID uuid.UUID) (*models.Tag, error) {
	var tag models.Tag
	err := r.db.WithContext(ctx).Where("id = ? AND user_id = ?", id, userID).First(&tag).Error
	if err != nil {
		return nil, err
	}
	return &tag, nil
}

func (r *TagRepository) FindByIDs(ctx context.Context, ids []uuid.UUID, userID uuid.UUID) ([]models.Tag, error) {
	var tags []models.Tag
	err := r.db.WithContext(ctx).Where("id IN ? AND user_id = ?", ids, userID).Find(&tags).Error
	return tags, err
}

func (r *TagRepository) Delete(ctx context.Context, id, userID uuid.UUID) (int64, error) {
	res := r.db.WithContext(ctx).Where("id = ? AND user_id = ?", id, userID).Delete(&models.Tag{})
	return res.RowsAffected, res.Error
}

func (r *TagRepository) FindByName(ctx context.Context, name string, userID uuid.UUID) (*models.Tag, error) {
	var tag models.Tag
	err := r.db.WithContext(ctx).Where("name = ? AND user_id = ?", name, userID).First(&tag).Error
	if err != nil {
		return nil, err
	}
	return &tag, nil
}
