-- Migration: 006_create_note_images.sql
-- Description: Create note_images table for storing image URLs

CREATE TABLE IF NOT EXISTS note_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    note_id UUID NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
    image_url VARCHAR NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_note_images_note_id ON note_images(note_id);
