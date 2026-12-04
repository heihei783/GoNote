package dto

import "time"

// CreateNoteRequest represents note creation input
type CreateNoteRequest struct {
	Title    string   `json:"title" binding:"required,max=255"`
	Content  *string  `json:"content"`
	FolderID *string  `json:"folder_id"`
	IsPinned bool     `json:"is_pinned"`
	TagIDs   []string `json:"tag_ids"`
}

// UpdateNoteRequest represents note update input
type UpdateNoteRequest struct {
	Title    *string  `json:"title" binding:"omitempty,max=255"`
	Content  *string  `json:"content"`
	FolderID *string  `json:"folder_id"`
	IsPinned *bool    `json:"is_pinned"`
	TagIDs   []string `json:"tag_ids"`
}

// NoteResponse represents note data in responses
type NoteResponse struct {
	ID        string         `json:"id"`
	Title     string         `json:"title"`
	Content   *string        `json:"content"`
	IsPinned  bool           `json:"is_pinned"`
	FolderID  *string        `json:"folder_id"`
	Folder    *FolderResponse `json:"folder,omitempty"`
	Tags      []TagResponse  `json:"tags"`
	Images    []ImageResponse `json:"images"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
}

// ImageResponse represents image data in responses
type ImageResponse struct {
	ID        string    `json:"id"`
	ImageURL  string    `json:"image_url"`
	CreatedAt time.Time `json:"created_at"`
}

// NotesListResponse represents paginated notes list
type NotesListResponse struct {
	Notes       []NoteResponse `json:"notes"`
	Total       int64          `json:"total"`
	Page        int            `json:"page"`
	PageSize    int            `json:"page_size"`
	TotalPages  int            `json:"total_pages"`
}

// NoteQueryParams represents query parameters for listing notes
type NoteQueryParams struct {
	Page     int    `form:"page,default=1"`
	PageSize int    `form:"page_size,default=10"`
	Search   string `form:"search"`
	FolderID string `form:"folder_id"`
	TagID    string `form:"tag_id"`
	IsPinned *bool  `form:"is_pinned"`
}
