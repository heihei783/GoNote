package services

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"gonote/internal/apperr"
	"gonote/internal/models"
	"gonote/internal/repository"
)

type stubFolderRepo struct {
	folders []repository.FolderWithCount
}

func (r *stubFolderRepo) Create(_ context.Context, _ *models.Folder) error { return nil }
func (r *stubFolderRepo) FindAllByUserWithCounts(_ context.Context, _ uuid.UUID) ([]repository.FolderWithCount, error) {
	return r.folders, nil
}
func (r *stubFolderRepo) FindByID(_ context.Context, _ uuid.UUID, _ uuid.UUID) (*models.Folder, error) {
	return nil, gorm.ErrRecordNotFound
}
func (r *stubFolderRepo) Update(_ context.Context, _ *models.Folder) error { return nil }
func (r *stubFolderRepo) Delete(_ context.Context, id, userID uuid.UUID) (int64, error) {
	for _, f := range r.folders {
		if f.ID == id && f.UserID == userID {
			return 1, nil
		}
	}
	return 0, nil
}
func (r *stubFolderRepo) CountNotes(_ context.Context, _ uuid.UUID) (int64, error) { return 0, nil }

func TestFolderService_GetAllAndDelete(t *testing.T) {
	ctx := context.Background()
	userID := uuid.New()
	folderID := uuid.New()

	repo := &stubFolderRepo{
		folders: []repository.FolderWithCount{
			{
				Folder:    models.Folder{ID: folderID, UserID: userID, Name: "Work"},
				NoteCount: 7,
			},
		},
	}
	svc := NewFolderService(repo)

	list, err := svc.GetAll(ctx, userID)
	if err != nil {
		t.Fatalf("GetAll failed: %v", err)
	}
	if len(list) != 1 || list[0].NoteCount != 7 || list[0].Name != "Work" {
		t.Fatalf("unexpected folder list: %+v", list)
	}

	if err := svc.Delete(ctx, uuid.New(), userID); !errors.Is(err, apperr.ErrNotFound) {
		t.Fatalf("expected ErrNotFound for missing folder, got %v", err)
	}

	if err := svc.Delete(ctx, folderID, userID); err != nil {
		t.Fatalf("expected Delete to succeed, got %v", err)
	}
}
