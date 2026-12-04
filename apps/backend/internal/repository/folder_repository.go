package repository

import (
	"context"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"gonote/internal/models"
)

type FolderRepository struct {
	db *gorm.DB
}

func NewFolderRepository(db *gorm.DB) *FolderRepository {
	return &FolderRepository{db: db}
}

func (r *FolderRepository) Create(ctx context.Context, folder *models.Folder) error {
	return r.db.WithContext(ctx).Create(folder).Error
}

// FindAllByUserWithCounts fetches all folders for a user along with note counts in a single query.
func (r *FolderRepository) FindAllByUserWithCounts(ctx context.Context, userID uuid.UUID) ([]FolderWithCount, error) {
	var results []FolderWithCount
	err := r.db.WithContext(ctx).
		Model(&models.Folder{}).
		Select("folders.*, COUNT(notes.id) AS note_count").
		Joins("LEFT JOIN notes ON notes.folder_id = folders.id").
		Where("folders.user_id = ?", userID).
		Group("folders.id").
		Order("folders.created_at DESC").
		Scan(&results).Error
	return results, err
}

func (r *FolderRepository) FindByID(ctx context.Context, id, userID uuid.UUID) (*models.Folder, error) {
	var folder models.Folder
	err := r.db.WithContext(ctx).Where("id = ? AND user_id = ?", id, userID).First(&folder).Error
	if err != nil {
		return nil, err
	}
	return &folder, nil
}

func (r *FolderRepository) Update(ctx context.Context, folder *models.Folder) error {
	return r.db.WithContext(ctx).Model(folder).Select("name", "icon", "color", "updated_at").Updates(folder).Error
}

func (r *FolderRepository) Delete(ctx context.Context, id, userID uuid.UUID) (int64, error) {
	res := r.db.WithContext(ctx).Where("id = ? AND user_id = ?", id, userID).Delete(&models.Folder{})
	return res.RowsAffected, res.Error
}

func (r *FolderRepository) CountNotes(ctx context.Context, folderID uuid.UUID) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&models.Note{}).Where("folder_id = ?", folderID).Count(&count).Error
	return count, err
}
