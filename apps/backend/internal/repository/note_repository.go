package repository

import (
	"context"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"gonote/internal/dto"
	"gonote/internal/models"
)

type NoteRepository struct {
	db *gorm.DB
}

func NewNoteRepository(db *gorm.DB) *NoteRepository {
	return &NoteRepository{db: db}
}

func (r *NoteRepository) Create(ctx context.Context, note *models.Note) error {
	return r.db.WithContext(ctx).Create(note).Error
}

func (r *NoteRepository) FindAllByUser(ctx context.Context, userID uuid.UUID, params dto.NoteQueryParams) ([]models.Note, int64, error) {
	var notes []models.Note
	var total int64

	query := r.db.WithContext(ctx).Model(&models.Note{}).Where("notes.user_id = ?", userID)

	if params.Search != "" {
		searchPattern := "%" + params.Search + "%"
		query = query.Where("notes.title ILIKE ? OR notes.content ILIKE ?", searchPattern, searchPattern)
	}

	if params.FolderID != "" {
		if folderUUID, err := uuid.Parse(params.FolderID); err == nil {
			query = query.Where("notes.folder_id = ?", folderUUID)
		}
	}

	if params.IsPinned != nil {
		query = query.Where("notes.is_pinned = ?", *params.IsPinned)
	}

	if params.TagID != "" {
		if tagUUID, err := uuid.Parse(params.TagID); err == nil {
			query = query.Joins("JOIN note_tags ON note_tags.note_id = notes.id").
				Where("note_tags.tag_id = ?", tagUUID)
		}
	}

	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	offset := (params.Page - 1) * params.PageSize
	err := query.
		Preload("Tags").
		Preload("Images").
		Preload("Folder").
		Order("notes.is_pinned DESC, notes.updated_at DESC").
		Offset(offset).
		Limit(params.PageSize).
		Find(&notes).Error

	return notes, total, err
}

func (r *NoteRepository) FindByID(ctx context.Context, id, userID uuid.UUID) (*models.Note, error) {
	var note models.Note
	err := r.db.WithContext(ctx).
		Preload("Tags").
		Preload("Images").
		Preload("Folder").
		Where("id = ? AND user_id = ?", id, userID).
		First(&note).Error
	if err != nil {
		return nil, err
	}
	return &note, nil
}

func (r *NoteRepository) Update(ctx context.Context, note *models.Note) error {
	return r.db.WithContext(ctx).Model(note).
		Select("title", "content", "content_type", "is_pinned", "folder_id", "updated_at").
		Updates(note).Error
}

func (r *NoteRepository) UpdateTags(ctx context.Context, note *models.Note, tags []models.Tag) error {
	return r.db.WithContext(ctx).Model(note).Association("Tags").Replace(tags)
}

func (r *NoteRepository) Delete(ctx context.Context, id, userID uuid.UUID) (int64, error) {
	res := r.db.WithContext(ctx).Where("id = ? AND user_id = ?", id, userID).Delete(&models.Note{})
	return res.RowsAffected, res.Error
}

func (r *NoteRepository) AddImage(ctx context.Context, image *models.NoteImage) error {
	return r.db.WithContext(ctx).Create(image).Error
}
