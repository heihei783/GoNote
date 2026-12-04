package repository

import (
	"context"

	"github.com/google/uuid"
	"gonote/internal/dto"
	"gonote/internal/models"
)

// FolderWithCount pairs a Folder with its aggregated note count.
type FolderWithCount struct {
	models.Folder
	NoteCount int64 `gorm:"column:note_count"`
}

// UserRepo defines persistence operations for users.
type UserRepo interface {
	Create(ctx context.Context, user *models.User) error
	FindByEmail(ctx context.Context, email string) (*models.User, error)
	FindByID(ctx context.Context, id uuid.UUID) (*models.User, error)
	Update(ctx context.Context, user *models.User) error
}

// FolderRepo defines persistence operations for folders.
type FolderRepo interface {
	Create(ctx context.Context, folder *models.Folder) error
	FindAllByUserWithCounts(ctx context.Context, userID uuid.UUID) ([]FolderWithCount, error)
	FindByID(ctx context.Context, id, userID uuid.UUID) (*models.Folder, error)
	Update(ctx context.Context, folder *models.Folder) error
	Delete(ctx context.Context, id, userID uuid.UUID) (int64, error)
	CountNotes(ctx context.Context, folderID uuid.UUID) (int64, error)
}

// TagRepo defines persistence operations for tags.
type TagRepo interface {
	Create(ctx context.Context, tag *models.Tag) error
	FindAllByUser(ctx context.Context, userID uuid.UUID) ([]models.Tag, error)
	FindByID(ctx context.Context, id, userID uuid.UUID) (*models.Tag, error)
	FindByIDs(ctx context.Context, ids []uuid.UUID, userID uuid.UUID) ([]models.Tag, error)
	FindByName(ctx context.Context, name string, userID uuid.UUID) (*models.Tag, error)
	Delete(ctx context.Context, id, userID uuid.UUID) (int64, error)
}

// NoteRepo defines persistence operations for notes and note images.
type NoteRepo interface {
	Create(ctx context.Context, note *models.Note) error
	FindAllByUser(ctx context.Context, userID uuid.UUID, params dto.NoteQueryParams) ([]models.Note, int64, error)
	FindByID(ctx context.Context, id, userID uuid.UUID) (*models.Note, error)
	Update(ctx context.Context, note *models.Note) error
	UpdateTags(ctx context.Context, note *models.Note, tags []models.Tag) error
	Delete(ctx context.Context, id, userID uuid.UUID) (int64, error)
	AddImage(ctx context.Context, image *models.NoteImage) error
}
