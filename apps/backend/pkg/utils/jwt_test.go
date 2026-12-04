package utils

import (
	"testing"

	"github.com/google/uuid"
)

func TestJWTManager(t *testing.T) {
	mgr := NewJWTManager("test-secret-key", 60)
	userID := uuid.New()
	email := "user@example.com"

	token, err := mgr.GenerateToken(userID, email)
	if err != nil {
		t.Fatalf("GenerateToken failed: %v", err)
	}

	claims, err := mgr.ValidateToken(token)
	if err != nil {
		t.Fatalf("ValidateToken failed: %v", err)
	}
	if claims.UserID != userID.String() {
		t.Errorf("expected userID %s, got %s", userID, claims.UserID)
	}
	if claims.Email != email {
		t.Errorf("expected email %s, got %s", email, claims.Email)
	}

	otherMgr := NewJWTManager("wrong-secret", 60)
	if _, err := otherMgr.ValidateToken(token); err == nil {
		t.Fatal("expected ValidateToken to fail with wrong secret")
	}
}
