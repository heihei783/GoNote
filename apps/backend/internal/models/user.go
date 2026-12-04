package models

import (
	"time"

	"github.com/google/uuid"
)

type User struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Email        string    `gorm:"type:varchar(255);uniqueIndex;not null" json:"email"`
	PasswordHash string    `gorm:"type:varchar;not null" json:"-"`
	FirstName    *string   `gorm:"type:varchar(50)" json:"first_name"`
	LastName     *string   `gorm:"type:varchar(50)" json:"last_name"`
	Bio          *string   `gorm:"type:text" json:"bio"`
	AvatarURL    *string   `gorm:"type:varchar" json:"avatar_url"`
	CreatedAt    time.Time `gorm:"autoCreateTime" json:"created_at"`
	UpdatedAt    time.Time `gorm:"autoUpdateTime" json:"updated_at"`
}

func (User) TableName() string {
	return "users"
}
