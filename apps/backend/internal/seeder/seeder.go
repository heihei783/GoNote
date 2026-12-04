package seeder

import (
	"log"
	"time"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"gonote/internal/models"
)

// SeedAll seeds the database with demo data
func SeedAll(db *gorm.DB) error {
	log.Println("Starting database seeding...")

	// Check if demo user already exists
	var existingUser models.User
	if err := db.Where("email = ?", "demo@gonote.app").First(&existingUser).Error; err == nil {
		log.Println("Demo user already exists, skipping seeding...")
		return nil
	}

	// Create demo user
	user, err := seedUser(db)
	if err != nil {
		return err
	}
	log.Printf("Created demo user: %s", user.Email)

	// Create folders
	folders, err := seedFolders(db, user.ID)
	if err != nil {
		return err
	}
	log.Printf("Created %d folders", len(folders))

	// Create tags
	tags, err := seedTags(db, user.ID)
	if err != nil {
		return err
	}
	log.Printf("Created %d tags", len(tags))

	// Create notes
	notes, err := seedNotes(db, user.ID, folders, tags)
	if err != nil {
		return err
	}
	log.Printf("Created %d notes", len(notes))

	log.Println("Database seeding completed successfully!")
	return nil
}

func seedUser(db *gorm.DB) (*models.User, error) {
	// Hash password
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte("demo123"), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	firstName := "Demo"
	lastName := "User"
	bio := "Welcome to GoNote! This is a demo account to explore all features."

	user := &models.User{
		ID:           uuid.New(),
		Email:        "demo@gonote.app",
		PasswordHash: string(hashedPassword),
		FirstName:    &firstName,
		LastName:     &lastName,
		Bio:          &bio,
	}

	if err := db.Create(user).Error; err != nil {
		return nil, err
	}

	return user, nil
}

func seedFolders(db *gorm.DB, userID uuid.UUID) ([]models.Folder, error) {
	folderData := []struct {
		Name        string
		Description string
		Icon        string
		Color       string
	}{
		{"Personal", "Personal notes and thoughts", "person", "#6467f2"},
		{"Work", "Work-related notes and tasks", "work", "#f59e0b"},
		{"Projects", "Project planning and documentation", "rocket_launch", "#10b981"},
		{"Ideas", "Creative ideas and brainstorming", "lightbulb", "#8b5cf6"},
		{"Archive", "Archived notes for reference", "archive", "#6b7280"},
		{"Learning", "Study notes and resources", "school", "#ec4899"},
	}

	var folders []models.Folder
	for _, fd := range folderData {
		desc := fd.Description
		icon := fd.Icon
		color := fd.Color
		folder := models.Folder{
			ID:          uuid.New(),
			UserID:      userID,
			Name:        fd.Name,
			Description: &desc,
			Icon:        &icon,
			Color:       &color,
		}
		if err := db.Create(&folder).Error; err != nil {
			return nil, err
		}
		folders = append(folders, folder)
	}

	return folders, nil
}

func seedTags(db *gorm.DB, userID uuid.UUID) ([]models.Tag, error) {
	tagData := []struct {
		Name  string
		Color string
	}{
		{"Important", "#ef4444"},
		{"Todo", "#f59e0b"},
		{"Reference", "#3b82f6"},
		{"Meeting", "#8b5cf6"},
		{"Research", "#06b6d4"},
		{"Personal", "#ec4899"},
		{"Urgent", "#dc2626"},
		{"Completed", "#10b981"},
	}

	var tags []models.Tag
	for _, td := range tagData {
		color := td.Color
		tag := models.Tag{
			ID:     uuid.New(),
			UserID: userID,
			Name:   td.Name,
			Color:  &color,
		}
		if err := db.Create(&tag).Error; err != nil {
			return nil, err
		}
		tags = append(tags, tag)
	}

	return tags, nil
}

func seedNotes(db *gorm.DB, userID uuid.UUID, folders []models.Folder, tags []models.Tag) ([]models.Note, error) {
	// Helper function to get folder ID by name
	getFolderID := func(name string) *uuid.UUID {
		for _, f := range folders {
			if f.Name == name {
				return &f.ID
			}
		}
		return nil
	}

	// Helper function to get tags by names
	getTagsByNames := func(names ...string) []models.Tag {
		var result []models.Tag
		for _, name := range names {
			for _, t := range tags {
				if t.Name == name {
					result = append(result, t)
					break
				}
			}
		}
		return result
	}

	noteData := []struct {
		Title    string
		Content  string
		Folder   string
		IsPinned bool
		Tags     []string
	}{
		{
			Title: "Welcome to GoNote! 🎉",
			Content: `# Welcome to GoNote!

Thank you for trying out GoNote - your simple and powerful note-taking companion.

## Getting Started

Here are some things you can do:

1. **Create Notes** - Click the "New Note" button to start writing
2. **Organize with Folders** - Keep your notes organized by topics
3. **Use Tags** - Add tags for quick filtering and search
4. **Pin Important Notes** - Keep your most important notes at the top

## Features

- 📝 Rich text editing
- 📁 Folder organization
- 🏷️ Tag system
- 📌 Pin notes
- 🔍 Quick search
- 🌙 Dark mode

Enjoy your note-taking journey!`,
			Folder:   "Personal",
			IsPinned: true,
			Tags:     []string{"Important", "Reference"},
		},
		{
			Title: "Weekly Team Meeting Notes - Q1 Planning",
			Content: `# Weekly Team Meeting - January 11, 2026

## Attendees
- John (PM)
- Sarah (Dev Lead)
- Mike (Designer)
- Lisa (QA)

## Agenda

### 1. Q1 Goals Review
- Increase user engagement by 25%
- Launch mobile app beta
- Improve onboarding flow

### 2. Current Sprint Status
| Feature | Status | Owner |
|---------|--------|-------|
| User Dashboard | In Progress | Sarah |
| Notification System | Done | Mike |
| Export Feature | Pending | Lisa |

### 3. Blockers
- Need design assets for new landing page
- API rate limiting issues

## Action Items
- [ ] Sarah: Complete dashboard by Friday
- [ ] Mike: Share design specs by EOD
- [ ] Lisa: Set up staging environment

## Next Meeting
January 18, 2026 at 10:00 AM`,
			Folder:   "Work",
			IsPinned: true,
			Tags:     []string{"Meeting", "Important"},
		},
		{
			Title: "Project: Mobile App MVP",
			Content: `# Mobile App MVP Planning

## Overview
Develop a mobile version of GoNote for iOS and Android.

## Tech Stack
- **Framework**: React Native
- **State Management**: Zustand
- **API**: REST (existing backend)
- **Local Storage**: SQLite + AsyncStorage

## MVP Features
1. ✅ User authentication
2. ⏳ Note creation/editing
3. ⏳ Folder navigation
4. 📋 Offline support
5. 📋 Push notifications

## Timeline
| Phase | Duration | Target |
|-------|----------|--------|
| Design | 2 weeks | Jan 25 |
| Development | 6 weeks | Mar 8 |
| Testing | 2 weeks | Mar 22 |
| Beta Release | 1 week | Mar 29 |

## Risk Assessment
- Limited resources for both platforms
- Offline sync complexity
- App store approval delays`,
			Folder:   "Projects",
			IsPinned: false,
			Tags:     []string{"Todo", "Research"},
		},
		{
			Title: "Learning: Go Best Practices",
			Content: `# Go (Golang) Best Practices

## Code Organization

### Project Structure
` + "```" + `
/cmd          - Main applications
/internal     - Private code
/pkg          - Public libraries
/api          - API definitions
/config       - Configuration
` + "```" + `

### Naming Conventions
- Use camelCase for unexported
- Use PascalCase for exported
- Short variable names for short scopes

## Error Handling

` + "```" + `go
// Good
if err != nil {
    return fmt.Errorf("failed to do X: %w", err)
}

// Use errors.Is and errors.As for comparison
if errors.Is(err, sql.ErrNoRows) {
    return nil, ErrNotFound
}
` + "```" + `

## Concurrency Patterns

### Worker Pool
` + "```" + `go
func worker(jobs <-chan Job, results chan<- Result) {
    for job := range jobs {
        results <- process(job)
    }
}
` + "```" + `

## Testing
- Table-driven tests
- Use testify for assertions
- Mock external dependencies`,
			Folder:   "Learning",
			IsPinned: false,
			Tags:     []string{"Reference", "Research"},
		},
		{
			Title: "Recipe: Nasi Goreng Spesial 🍳",
			Content: `# Nasi Goreng Spesial

Resep nasi goreng yang enak dan mudah dibuat!

## Bahan-bahan
- 2 piring nasi putih (sisa kemarin lebih baik)
- 2 butir telur
- 3 siung bawang putih, cincang
- 5 siung bawang merah, iris
- 2 sdm kecap manis
- 1 sdm saus tiram
- Garam dan merica secukupnya
- Minyak goreng

## Bahan Pelengkap
- Kerupuk
- Acar mentimun
- Tomat iris
- Daun bawang

## Cara Membuat
1. Panaskan minyak, tumis bawang hingga harum
2. Masukkan telur, orak-arik
3. Masukkan nasi, aduk rata
4. Tambahkan kecap dan saus tiram
5. Bumbui garam dan merica
6. Aduk hingga rata dan matang
7. Sajikan dengan pelengkap

## Tips
- Gunakan nasi yang sudah dingin
- Gunakan api besar untuk hasil yang kering
- Jangan terlalu banyak bumbu cair

Selamat mencoba! 🍽️`,
			Folder:   "Personal",
			IsPinned: false,
			Tags:     []string{"Personal"},
		},
		{
			Title: "Daily Standup Template",
			Content: `# Daily Standup - [DATE]

## Yesterday
- What I completed yesterday

## Today
- What I plan to do today

## Blockers
- Any impediments or blockers

---

## Quick Notes
Use this template for your daily standups!`,
			Folder:   "Work",
			IsPinned: false,
			Tags:     []string{"Reference"},
		},
		{
			Title: "Ideas: App Feature Brainstorm",
			Content: `# Feature Brainstorm 💡

## User Experience
- [ ] Keyboard shortcuts (Ctrl+N for new note)
- [ ] Quick capture widget
- [ ] Voice notes transcription
- [ ] Handwriting recognition

## Organization
- [ ] Nested folders
- [ ] Smart folders (auto-categorize)
- [ ] Note templates
- [ ] Note linking (wiki-style)

## Collaboration
- [ ] Real-time collaboration
- [ ] Shared folders
- [ ] Comments on notes
- [ ] Version history

## AI Features 🤖
- [ ] Auto-tagging suggestions
- [ ] Content summarization
- [ ] Writing assistant
- [ ] Smart search with context

## Integration
- [ ] Calendar sync
- [ ] Email to note
- [ ] Browser extension
- [ ] Zapier/API hooks

---
Vote for your favorites in the next meeting!`,
			Folder:   "Ideas",
			IsPinned: true,
			Tags:     []string{"Important", "Todo"},
		},
		{
			Title: "API Documentation Reference",
			Content: `# GoNote API Reference

## Base URL
` + "```" + `
http://localhost:8080/api/v1
` + "```" + `

## Authentication
All protected endpoints require Bearer token.

` + "```" + `
Authorization: Bearer <token>
` + "```" + `

## Endpoints

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /auth/register | Register new user |
| POST | /auth/login | Login user |

### Notes
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /notes | List all notes |
| POST | /notes | Create note |
| GET | /notes/:id | Get note |
| PUT | /notes/:id | Update note |
| DELETE | /notes/:id | Delete note |

### Folders
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /folders | List folders |
| POST | /folders | Create folder |
| DELETE | /folders/:id | Delete folder |

### Tags
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /tags | List tags |
| POST | /tags | Create tag |
| DELETE | /tags/:id | Delete tag |`,
			Folder:   "Work",
			IsPinned: false,
			Tags:     []string{"Reference"},
		},
		{
			Title: "2026 Goals & Resolutions",
			Content: `# 2026 Goals 🎯

## Professional
- [ ] Complete AWS certification
- [ ] Learn Kubernetes
- [ ] Contribute to 3 open source projects
- [ ] Give a tech talk at meetup

## Personal
- [ ] Read 24 books (2 per month)
- [ ] Exercise 4x per week
- [ ] Learn to cook 10 new dishes
- [ ] Travel to 2 new countries

## Financial
- [ ] Save 20% of income
- [ ] Start investment portfolio
- [ ] Build emergency fund (6 months)

## Habits to Build
- Morning routine (5:30 AM wake up)
- Daily journaling
- Weekly review sessions
- Monthly goal check-ins

## Books to Read
1. "Atomic Habits" - James Clear
2. "Deep Work" - Cal Newport
3. "The Pragmatic Programmer"
4. "Designing Data-Intensive Applications"

---
Review progress every quarter!`,
			Folder:   "Personal",
			IsPinned: false,
			Tags:     []string{"Personal", "Important"},
		},
		{
			Title: "PostgreSQL Quick Reference",
			Content: `# PostgreSQL Quick Reference

## Connection
` + "```" + `bash
psql -h localhost -U postgres -d dbname
` + "```" + `

## Common Commands
` + "```" + `sql
-- List databases
\l

-- Connect to database
\c dbname

-- List tables
\dt

-- Describe table
\d tablename

-- List users
\du
` + "```" + `

## Useful Queries

### Table Size
` + "```" + `sql
SELECT pg_size_pretty(pg_total_relation_size('tablename'));
` + "```" + `

### Running Queries
` + "```" + `sql
SELECT pid, query, state 
FROM pg_stat_activity 
WHERE state != 'idle';
` + "```" + `

### Index Usage
` + "```" + `sql
SELECT indexrelname, idx_scan
FROM pg_stat_user_indexes
ORDER BY idx_scan DESC;
` + "```" + `

## Performance Tips
- Use EXPLAIN ANALYZE for query plans
- Create indexes on frequently queried columns
- Use connection pooling (PgBouncer)
- Regular VACUUM and ANALYZE`,
			Folder:   "Learning",
			IsPinned: false,
			Tags:     []string{"Reference", "Research"},
		},
		{
			Title: "Bug Fix: Login Redirect Issue",
			Content: `# Bug Report: Login Redirect Issue

## Description
After successful login, users are not redirected to the dashboard.

## Steps to Reproduce
1. Go to /login
2. Enter valid credentials
3. Click "Sign In"
4. Observe: stays on login page

## Expected Behavior
User should be redirected to /dashboard after successful login.

## Root Cause
The navigate() call was using '/' instead of '/dashboard'.

## Solution
` + "```" + `jsx
// Before
navigate('/');

// After
navigate('/dashboard');
` + "```" + `

## Files Changed
- src/components/Login.tsx
- src/components/Register.tsx

## Testing
- [x] Login redirects correctly
- [x] Register redirects correctly
- [x] Protected routes work
- [x] Logout redirects to landing

## Status: ✅ RESOLVED`,
			Folder:   "Work",
			IsPinned: false,
			Tags:     []string{"Completed"},
		},
		{
			Title: "Git Commands Cheatsheet",
			Content: `# Git Commands Cheatsheet

## Setup
` + "```" + `bash
git config --global user.name "Your Name"
git config --global user.email "email@example.com"
` + "```" + `

## Basic Commands
` + "```" + `bash
git init                  # Initialize repo
git clone <url>           # Clone repo
git status               # Check status
git add .                # Stage all
git commit -m "message"  # Commit
git push                 # Push to remote
git pull                 # Pull from remote
` + "```" + `

## Branching
` + "```" + `bash
git branch               # List branches
git branch <name>        # Create branch
git checkout <name>      # Switch branch
git checkout -b <name>   # Create & switch
git merge <branch>       # Merge branch
git branch -d <name>     # Delete branch
` + "```" + `

## Undoing
` + "```" + `bash
git reset HEAD~1         # Undo last commit (keep changes)
git reset --hard HEAD~1  # Undo last commit (discard)
git revert <commit>      # Revert specific commit
git stash                # Stash changes
git stash pop            # Apply stashed changes
` + "```" + `

## Advanced
` + "```" + `bash
git rebase -i HEAD~3     # Interactive rebase
git cherry-pick <commit> # Cherry pick commit
git bisect start         # Binary search for bug
` + "```" + ``,
			Folder:   "Learning",
			IsPinned: false,
			Tags:     []string{"Reference"},
		},
		{
			Title: "Meeting: Product Roadmap Review",
			Content: `# Product Roadmap Review

## Date: January 10, 2026

## Q1 2026 Priorities
1. **Core Stability**
   - Performance optimization
   - Bug fixes from feedback
   - Security audit

2. **Mobile App Beta**
   - iOS version first
   - Android to follow
   - Core features only

3. **User Experience**
   - Onboarding improvements
   - Keyboard shortcuts
   - Better search

## Q2 2026 Plans
- Collaboration features
- Note sharing
- Export options (PDF, Markdown)

## Decisions Made
- ✅ Focus on mobile first
- ✅ Delay collaboration to Q2
- ✅ Hire 2 more developers

## Next Steps
- [ ] Create mobile app wireframes
- [ ] Technical spec for offline sync
- [ ] User research for collaboration`,
			Folder:   "Work",
			IsPinned: false,
			Tags:     []string{"Meeting"},
		},
		{
			Title: "Archived: Old Project Notes",
			Content: `# Old Project Notes (Archived)

This note contains archived information from previous project.

## Legacy System Migration
- Migrated from PHP to Go
- Completed: December 2025
- Documentation: [internal wiki]

## Lessons Learned
1. Start with good documentation
2. Incremental migration works best
3. Always have rollback plan

---

*Archived for reference purposes*`,
			Folder:   "Archive",
			IsPinned: false,
			Tags:     []string{"Completed"},
		},
		{
			Title: "Quick Note: Important Links",
			Content: `# Important Links 🔗

## Internal
- Dashboard: http://localhost:5173
- API Docs: http://localhost:8080/docs
- Admin Panel: http://localhost:8080/admin

## Development
- GitHub: https://github.com/organization/gonote
- Jira: https://company.atlassian.net
- Figma: https://figma.com/project

## Learning Resources
- Go Official Docs: https://go.dev/doc
- React Docs: https://react.dev
- TailwindCSS: https://tailwindcss.com

## Tools
- Postman Collection: [shared drive]
- Database Admin: pgAdmin
- Logs: http://localhost:3100

---
*Keep this note handy!*`,
			Folder:   "",
			IsPinned: false,
			Tags:     []string{"Reference"},
		},
	}

	var notes []models.Note
	for _, nd := range noteData {
		content := nd.Content
		note := models.Note{
			ID:        uuid.New(),
			UserID:    userID,
			FolderID:  getFolderID(nd.Folder),
			Title:     nd.Title,
			Content:   &content,
			IsPinned:  nd.IsPinned,
			CreatedAt: time.Now().Add(-time.Duration(len(notes)) * time.Hour), // Stagger creation times
			UpdatedAt: time.Now(),
			Tags:      getTagsByNames(nd.Tags...),
		}

		if err := db.Create(&note).Error; err != nil {
			return nil, err
		}
		notes = append(notes, note)
	}

	return notes, nil
}
