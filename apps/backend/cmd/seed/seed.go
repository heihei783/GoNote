package main

import (
	"log"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	gormLogger "gorm.io/gorm/logger"

	"gonote/config"
	"gonote/internal/seeder"
)

func main() {
	log.Println("GoNote Database Seeder")
	log.Println("======================")

	// Load configuration
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("Failed to load config: %v", err)
	}

	// Connect to database
	gormConfig := &gorm.Config{
		Logger: gormLogger.Default.LogMode(gormLogger.Info),
	}

	db, err := gorm.Open(postgres.Open(cfg.GetDSN()), gormConfig)
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}
	log.Println("Connected to PostgreSQL database")

	// Note: Migrations are handled by SQL files in /migrations folder
	// Run them manually if tables don't exist:
	// psql -U postgres -d gonote -f migrations/001_create_users.sql
	// ... etc

	// Run seeder
	if err := seeder.SeedAll(db); err != nil {
		log.Fatalf("Seeding failed: %v", err)
	}

	log.Println("")
	log.Println("======================")
	log.Println("Seeding Complete!")
	log.Println("")
	log.Println("Demo Account:")
	log.Println("  Email: demo@gonote.app")
	log.Println("  Password: demo123")
	log.Println("======================")
}
