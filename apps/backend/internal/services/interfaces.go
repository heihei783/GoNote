package services

import (
	"context"

	"github.com/google/uuid"
	"gonote/internal/dto"
)

// AuthServicer defines authentication and user profile operations.
type AuthServicer interface {
	Register(ctx context.Context, req dto.RegisterRequest) (*dto.AuthResponse, error)
	Login(ctx context.Context, req dto.LoginRequest) (*dto.AuthResponse, error)
	GetProfile(ctx context.Context, userID uuid.UUID) (*dto.UserDTO, error)
	UpdateProfile(ctx context.Context, userID uuid.UUID, req dto.UpdateProfileRequest) (*dto.UserDTO, error)
	UpdateAvatar(ctx context.Context, userID uuid.UUID, avatarURL string) error
}

// FolderServicer defines folder business operations.
type FolderServicer interface {
	Create(ctx context.Context, userID uuid.UUID, req dto.CreateFolderRequest) (*dto.FolderResponse, error)
	GetAll(ctx context.Context, userID uuid.UUID) ([]dto.FolderResponse, error)
	GetByID(ctx context.Context, id, userID uuid.UUID) (*dto.FolderResponse, error)
	Update(ctx context.Context, id, userID uuid.UUID, req dto.UpdateFolderRequest) (*dto.FolderResponse, error)
	Delete(ctx context.Context, id, userID uuid.UUID) error
}

// TagServicer defines tag business operations.
type TagServicer interface {
	Create(ctx context.Context, userID uuid.UUID, req dto.CreateTagRequest) (*dto.TagResponse, error)
	GetAll(ctx context.Context, userID uuid.UUID) ([]dto.TagResponse, error)
	Delete(ctx context.Context, id, userID uuid.UUID) error
}

// NoteServicer defines note business operations.
type NoteServicer interface {
	Create(ctx context.Context, userID uuid.UUID, req dto.CreateNoteRequest) (*dto.NoteResponse, error)
	GetAll(ctx context.Context, userID uuid.UUID, params dto.NoteQueryParams) (*dto.NotesListResponse, error)
	GetByID(ctx context.Context, id, userID uuid.UUID) (*dto.NoteResponse, error)
	Update(ctx context.Context, id, userID uuid.UUID, req dto.UpdateNoteRequest) (*dto.NoteResponse, error)
	Delete(ctx context.Context, id, userID uuid.UUID) error
	AddImage(ctx context.Context, noteID, userID uuid.UUID, imageURL string) (*dto.ImageResponse, error)
}
