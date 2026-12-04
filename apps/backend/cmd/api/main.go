package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	gormLogger "gorm.io/gorm/logger"

	"gonote/config"
	"gonote/internal/agent"
	"gonote/internal/handlers"
	"gonote/internal/middleware"
	"gonote/internal/models"
	"gonote/internal/repository"
	"gonote/internal/services"
	"gonote/pkg/logger"
	"gonote/pkg/utils"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		panic(fmt.Sprintf("failed to load configuration: %v", err))
	}

	log, err := logger.New(cfg.GinMode)
	if err != nil {
		panic(fmt.Sprintf("failed to initialize logger: %v", err))
	}
	defer func() { _ = log.Sync() }()

	log.Info("Starting GoNote API server...")

	// PostgreSQL is optional in local/AI-only open-source mode.
	db, err := connectDB(cfg)
	if err != nil {
		log.Warnf("PostgreSQL unavailable (%v); running in local AI-only mode without DB persistence", err)
		db = nil
	} else {
		log.Info("Connected to PostgreSQL database")
		if cfg.GinMode != "release" {
			if err := db.AutoMigrate(
				&models.User{},
				&models.Folder{},
				&models.Tag{},
				&models.Note{},
				&models.NoteImage{},
			); err != nil {
				log.Warnf("Auto-migration warning: %v", err)
			}
		}
	}

	if cfg.GinMode == "release" {
		gin.SetMode(gin.ReleaseMode)
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	router := gin.New()
	router.Use(gin.Recovery())
	router.Use(middleware.RequestLogger(log))
	if err := router.SetTrustedProxies(cfg.TrustedProxies); err != nil {
		log.Fatalf("Failed to set trusted proxies: %v", err)
	}

	router.Use(middleware.CORSMiddleware(cfg.CORSOrigin))
	router.Use(middleware.RateLimitMiddleware(ctx, 300))

	router.GET("/health", func(c *gin.Context) {
		if db == nil {
			c.JSON(http.StatusOK, gin.H{"status": "ok", "mode": "local-ai"})
			return
		}
		sqlDB, err := db.DB()
		if err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"status": "unhealthy", "error": "database handle unavailable"})
			return
		}
		pingCtx, cancel := context.WithTimeout(c.Request.Context(), 2*time.Second)
		defer cancel()
		if err := sqlDB.PingContext(pingCtx); err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"status": "unhealthy", "error": "database unreachable"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"status": "ok", "mode": "full"})
	})

	// Eino AI Advisor (supports both server .env defaults and per-request client model config)
	advisor := agent.NewEinoAdvisor(cfg)
	aiHandler := handlers.NewAIHandler(advisor)

	api := router.Group("/api/v1")
	{
		ai := api.Group("/ai")
		{
			ai.POST("/analyze", aiHandler.Analyze)
			ai.POST("/chat", aiHandler.StreamChat)
		}

		if db != nil {
			jwtManager := utils.NewJWTManager(cfg.JWTSecret, cfg.JWTExpiryMinutes)

			userRepo := repository.NewUserRepository(db)
			folderRepo := repository.NewFolderRepository(db)
			tagRepo := repository.NewTagRepository(db)
			noteRepo := repository.NewNoteRepository(db)

			authService := services.NewAuthService(userRepo, jwtManager)
			folderService := services.NewFolderService(folderRepo)
			tagService := services.NewTagService(tagRepo)
			noteService := services.NewNoteService(noteRepo, tagRepo, folderRepo)

			authHandler := handlers.NewAuthHandler(authService)
			folderHandler := handlers.NewFolderHandler(folderService)
			tagHandler := handlers.NewTagHandler(tagService)
			noteHandler := handlers.NewNoteHandler(noteService)

			var uploadHandler *handlers.UploadHandler
			if cfg.MinIOEndpoint != "" && cfg.MinIOAccessKey != "" {
				uploadHandler, err = handlers.NewUploadHandler(cfg, noteService, authService)
				if err != nil {
					log.Warnf("MinIO upload handler not available: %v", err)
				} else {
					log.Info("MinIO upload handler initialized")
				}
			}

			auth := api.Group("/auth")
			{
				auth.POST("/register", authHandler.Register)
				auth.POST("/login", authHandler.Login)
			}

			protected := api.Group("")
			protected.Use(middleware.AuthMiddleware(jwtManager))
			{
				user := protected.Group("/user")
				{
					user.GET("/profile", authHandler.GetProfile)
					user.PUT("/profile", authHandler.UpdateProfile)
					if uploadHandler != nil {
						user.POST("/avatar", uploadHandler.UploadAvatar)
					}
				}

				folders := protected.Group("/folders")
				{
					folders.GET("", folderHandler.GetAll)
					folders.POST("", folderHandler.Create)
					folders.GET("/:id", folderHandler.GetByID)
					folders.PUT("/:id", folderHandler.Update)
					folders.DELETE("/:id", folderHandler.Delete)
				}

				tags := protected.Group("/tags")
				{
					tags.GET("", tagHandler.GetAll)
					tags.POST("", tagHandler.Create)
					tags.DELETE("/:id", tagHandler.Delete)
				}

				notes := protected.Group("/notes")
				{
					notes.GET("", noteHandler.GetAll)
					notes.POST("", noteHandler.Create)
					notes.GET("/:id", noteHandler.GetByID)
					notes.PUT("/:id", noteHandler.Update)
					notes.DELETE("/:id", noteHandler.Delete)
					if uploadHandler != nil {
						notes.POST("/:note_id/images", uploadHandler.UploadNoteImage)
					}
				}
			}
		}
	}

	srv := &http.Server{
		Addr:              fmt.Sprintf(":%s", cfg.Port),
		Handler:           router,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		log.Infof("Server listening on %s", srv.Addr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("Failed to start server: %v", err)
		}
	}()

	<-ctx.Done()
	log.Info("Shutdown signal received, draining connections...")

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Errorf("Graceful shutdown error: %v", err)
	}
	if db != nil {
		if sqlDB, err := db.DB(); err == nil {
			_ = sqlDB.Close()
		}
	}
	log.Info("Server stopped cleanly")
}

func connectDB(cfg *config.Config) (*gorm.DB, error) {
	gormCfg := &gorm.Config{}
	if cfg.GinMode == "release" {
		gormCfg.Logger = gormLogger.Default.LogMode(gormLogger.Silent)
	} else {
		gormCfg.Logger = gormLogger.Default.LogMode(gormLogger.Info)
	}

	db, err := gorm.Open(postgres.Open(cfg.GetDSN()), gormCfg)
	if err != nil {
		return nil, err
	}

	sqlDB, err := db.DB()
	if err != nil {
		return nil, err
	}
	sqlDB.SetMaxIdleConns(10)
	sqlDB.SetMaxOpenConns(100)
	sqlDB.SetConnMaxLifetime(time.Hour)
	sqlDB.SetConnMaxIdleTime(10 * time.Minute)

	return db, nil
}
