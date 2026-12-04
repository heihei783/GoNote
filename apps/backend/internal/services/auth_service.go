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
	"gonote/pkg/utils"
)

type AuthService struct {
	userRepo repository.UserRepo
	tokens   utils.TokenManager
}

func NewAuthService(userRepo repository.UserRepo, tokens utils.TokenManager) *AuthService {
	return &AuthService{
		userRepo: userRepo,
		tokens:   tokens,
	}
}

func (s *AuthService) Register(ctx context.Context, req dto.RegisterRequest) (*dto.AuthResponse, error) {
	existing, err := s.userRepo.FindByEmail(ctx, req.Email)
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to check email availability", err)
	}
	if existing != nil {
		return nil, apperr.New(apperr.ErrConflict, "email already registered")
	}

	hashedPassword, err := utils.HashPassword(req.Password)
	if err != nil {
		return nil, apperr.Wrap(apperr.ErrInvalidInput, "invalid password", err)
	}

	user := &models.User{
		Email:        req.Email,
		PasswordHash: hashedPassword,
	}

	if err := s.userRepo.Create(ctx, user); err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to create user", err)
	}

	token, err := s.tokens.GenerateToken(user.ID, user.Email)
	if err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to generate token", err)
	}

	return &dto.AuthResponse{
		Token: token,
		User:  mapUserToDTO(user),
	}, nil
}

func (s *AuthService) Login(ctx context.Context, req dto.LoginRequest) (*dto.AuthResponse, error) {
	user, err := s.userRepo.FindByEmail(ctx, req.Email)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, apperr.New(apperr.ErrUnauthorized, "invalid email or password")
		}
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to find user", err)
	}

	if !utils.CheckPassword(req.Password, user.PasswordHash) {
		return nil, apperr.New(apperr.ErrUnauthorized, "invalid email or password")
	}

	token, err := s.tokens.GenerateToken(user.ID, user.Email)
	if err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to generate token", err)
	}

	return &dto.AuthResponse{
		Token: token,
		User:  mapUserToDTO(user),
	}, nil
}

func (s *AuthService) GetProfile(ctx context.Context, userID uuid.UUID) (*dto.UserDTO, error) {
	user, err := s.userRepo.FindByID(ctx, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, apperr.New(apperr.ErrNotFound, "user not found")
		}
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to get profile", err)
	}
	result := mapUserToDTO(user)
	return &result, nil
}

func (s *AuthService) UpdateProfile(ctx context.Context, userID uuid.UUID, req dto.UpdateProfileRequest) (*dto.UserDTO, error) {
	user, err := s.userRepo.FindByID(ctx, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, apperr.New(apperr.ErrNotFound, "user not found")
		}
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to get user", err)
	}

	if req.FirstName != nil {
		user.FirstName = req.FirstName
	}
	if req.LastName != nil {
		user.LastName = req.LastName
	}
	if req.Bio != nil {
		user.Bio = req.Bio
	}

	if err := s.userRepo.Update(ctx, user); err != nil {
		return nil, apperr.Wrap(apperr.ErrInternal, "failed to update profile", err)
	}

	result := mapUserToDTO(user)
	return &result, nil
}

func (s *AuthService) UpdateAvatar(ctx context.Context, userID uuid.UUID, avatarURL string) error {
	user, err := s.userRepo.FindByID(ctx, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return apperr.New(apperr.ErrNotFound, "user not found")
		}
		return apperr.Wrap(apperr.ErrInternal, "failed to get user", err)
	}

	user.AvatarURL = &avatarURL
	if err := s.userRepo.Update(ctx, user); err != nil {
		return apperr.Wrap(apperr.ErrInternal, "failed to update avatar", err)
	}
	return nil
}

func mapUserToDTO(user *models.User) dto.UserDTO {
	return dto.UserDTO{
		ID:        user.ID.String(),
		Email:     user.Email,
		FirstName: user.FirstName,
		LastName:  user.LastName,
		Bio:       user.Bio,
		AvatarURL: user.AvatarURL,
	}
}
