package dto

import "time"

// CreateTagRequest represents tag creation input
type CreateTagRequest struct {
	Name  string  `json:"name" binding:"required,max=50"`
	Color *string `json:"color" binding:"omitempty,max=20"`
}

// TagResponse represents tag data in responses
type TagResponse struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Color     *string   `json:"color"`
	CreatedAt time.Time `json:"created_at"`
}
