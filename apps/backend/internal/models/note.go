package models

import (
	"time"

	"github.com/google/uuid"
)

type Note struct {
	ID        uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID    uuid.UUID  `gorm:"type:uuid;not null;index" json:"user_id"`
	FolderID  *uuid.UUID `gorm:"type:uuid;index" json:"folder_id"`
	Title     string     `gorm:"type:varchar(255);not null" json:"title"`
	Content   *string    `gorm:"type:text" json:"content"`
	IsPinned  bool       `gorm:"default:false" json:"is_pinned"`
	CreatedAt time.Time  `gorm:"autoCreateTime" json:"created_at"`
	UpdatedAt time.Time  `gorm:"autoUpdateTime" json:"updated_at"`
	User      User       `gorm:"foreignKey:UserID" json:"-"`
	Folder    *Folder    `gorm:"foreignKey:FolderID" json:"folder,omitempty"`
	Tags      []Tag      `gorm:"many2many:note_tags" json:"tags,omitempty"`
	Images    []NoteImage `gorm:"foreignKey:NoteID" json:"images,omitempty"`
}

func (Note) TableName() string {
	return "notes"
}

type NoteImage struct {
	ID        uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	NoteID    uuid.UUID `gorm:"type:uuid;not null;index" json:"note_id"`
	ImageURL  string    `gorm:"type:varchar;not null" json:"image_url"`
	CreatedAt time.Time `gorm:"autoCreateTime" json:"created_at"`
}

func (NoteImage) TableName() string {
	return "note_images"
}
