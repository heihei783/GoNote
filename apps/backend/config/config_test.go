package config

import "testing"

func TestConfigValidate(t *testing.T) {
	t.Run("rejects default JWT secret in release mode", func(t *testing.T) {
		cfg := &Config{
			GinMode:          "release",
			JWTSecret:        defaultJWTSecret,
			JWTExpiryMinutes: 60,
			MaxUploadSizeMB:  5,
		}
		if err := cfg.Validate(); err == nil {
			t.Fatal("expected error for default JWT secret in release mode, got nil")
		}
	})

	t.Run("accepts strong JWT secret in release mode", func(t *testing.T) {
		cfg := &Config{
			GinMode:          "release",
			JWTSecret:        "super-strong-production-secret-32-chars",
			JWTExpiryMinutes: 60,
			MaxUploadSizeMB:  5,
		}
		if err := cfg.Validate(); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
	})

	t.Run("rejects non-positive JWT expiry", func(t *testing.T) {
		cfg := &Config{
			GinMode:          "debug",
			JWTSecret:        defaultJWTSecret,
			JWTExpiryMinutes: 0,
			MaxUploadSizeMB:  5,
		}
		if err := cfg.Validate(); err == nil {
			t.Fatal("expected error for zero JWTExpiryMinutes, got nil")
		}
	})
}
