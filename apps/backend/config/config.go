package config

import (
	"errors"
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

const defaultJWTSecret = "default-secret-change-me"

// Config holds all application configuration loaded from environment variables.
type Config struct {
	// Server
	Port           string
	GinMode        string
	TrustedProxies []string

	// Database
	DBHost     string
	DBPort     string
	DBUser     string
	DBPassword string
	DBName     string
	DBSSLMode  string
	DBTimeZone string

	// JWT
	JWTSecret        string
	JWTExpiryMinutes int

	// MinIO / Upload
	MinIOEndpoint   string
	MinIOAccessKey  string
	MinIOSecretKey  string
	MinIOBucket     string
	MinIOUseSSL     bool
	MaxUploadSizeMB int64

	// CORS
	CORSOrigin string

	// AI / LLM (Eino)
	LLMProvider string
	LLMAPIKey   string
	LLMBaseURL  string
	LLMModel    string
}

// Load reads configuration from .env (if present) and environment variables, then validates it.
func Load() (*Config, error) {
	if err := godotenv.Load(); err != nil {
		log.Println("No .env file found, using environment variables")
	}

	jwtExpiryStr := getEnv("JWT_EXPIRY_MINUTES", "60")
	jwtExpiry, err := strconv.Atoi(jwtExpiryStr)
	if err != nil {
		return nil, fmt.Errorf("invalid JWT_EXPIRY_MINUTES %q: %w", jwtExpiryStr, err)
	}

	minioSSLStr := getEnv("MINIO_USE_SSL", "false")
	minioSSL, err := strconv.ParseBool(minioSSLStr)
	if err != nil {
		return nil, fmt.Errorf("invalid MINIO_USE_SSL %q: %w", minioSSLStr, err)
	}

	maxUploadStr := getEnv("MAX_UPLOAD_SIZE_MB", "5")
	maxUploadMB, err := strconv.ParseInt(maxUploadStr, 10, 64)
	if err != nil {
		return nil, fmt.Errorf("invalid MAX_UPLOAD_SIZE_MB %q: %w", maxUploadStr, err)
	}

	cfg := &Config{
		Port:             getEnv("PORT", "8080"),
		GinMode:          getEnv("GIN_MODE", "debug"),
		TrustedProxies:   splitCSV(os.Getenv("TRUSTED_PROXIES")),
		DBHost:           getEnv("DB_HOST", "localhost"),
		DBPort:           getEnv("DB_PORT", "5432"),
		DBUser:           getEnv("DB_USER", "postgres"),
		DBPassword:       getEnv("DB_PASSWORD", ""),
		DBName:           getEnv("DB_NAME", "gonote"),
		DBSSLMode:        getEnv("DB_SSLMODE", "disable"),
		DBTimeZone:       getEnv("DB_TIMEZONE", "Asia/Shanghai"),
		JWTSecret:        getEnv("JWT_SECRET", defaultJWTSecret),
		JWTExpiryMinutes: jwtExpiry,
		MinIOEndpoint:    getEnv("MINIO_ENDPOINT", "localhost:9000"),
		MinIOAccessKey:   getEnv("MINIO_ACCESS_KEY", ""),
		MinIOSecretKey:   getEnv("MINIO_SECRET_KEY", ""),
		MinIOBucket:      getEnv("MINIO_BUCKET", "notes-images"),
		MinIOUseSSL:      minioSSL,
		MaxUploadSizeMB:  maxUploadMB,
		CORSOrigin:       getEnv("CORS_ORIGIN", "http://localhost:5173"),
		LLMProvider:      getEnv("LLM_PROVIDER", "openai"),
		LLMAPIKey:        os.Getenv("LLM_API_KEY"),
		LLMBaseURL:       getEnv("LLM_BASE_URL", "https://api.openai.com/v1"),
		LLMModel:         getEnv("LLM_MODEL", "deepseek-flash"),
	}

	if err := cfg.Validate(); err != nil {
		return nil, err
	}
	return cfg, nil
}

// Validate checks invariants required for safe execution.
func (c *Config) Validate() error {
	if c.JWTExpiryMinutes <= 0 {
		return errors.New("JWT_EXPIRY_MINUTES must be greater than 0")
	}
	if c.MaxUploadSizeMB <= 0 {
		return errors.New("MAX_UPLOAD_SIZE_MB must be greater than 0")
	}
	if c.GinMode == "release" {
		if c.JWTSecret == "" || c.JWTSecret == defaultJWTSecret {
			return errors.New("JWT_SECRET must be set to a strong secret in release mode")
		}
	}
	return nil
}

// GetDSN returns the PostgreSQL connection string.
func (c *Config) GetDSN() string {
	return fmt.Sprintf(
		"host=%s user=%s password=%s dbname=%s port=%s sslmode=%s TimeZone=%s",
		c.DBHost, c.DBUser, c.DBPassword, c.DBName, c.DBPort, c.DBSSLMode, c.DBTimeZone,
	)
}

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

func splitCSV(raw string) []string {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if trimmed := strings.TrimSpace(p); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}
