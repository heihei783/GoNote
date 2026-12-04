package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/cloudwego/eino/schema"
	"github.com/gin-gonic/gin"

	"gonote/internal/dto"
)

type stubAdvisor struct {
	reply string
}

func (s *stubAdvisor) Analyze(_ context.Context, _ dto.BillChatRequest) (string, []dto.PendingActionDTO, error) {
	return s.reply, nil, nil
}

func (s *stubAdvisor) StreamChat(_ context.Context, _ dto.BillChatRequest) (*schema.StreamReader[*schema.Message], func() []dto.PendingActionDTO, error) {
	sr, sw := schema.Pipe[*schema.Message](2)
	go func() {
		defer sw.Close()
		sw.Send(schema.AssistantMessage(s.reply, nil), nil)
	}()
	return sr, func() []dto.PendingActionDTO { return nil }, nil
}

func TestAIHandler(t *testing.T) {
	gin.SetMode(gin.TestMode)

	t.Run("returns 503 when advisor is not configured", func(t *testing.T) {
		r := gin.New()
		h := NewAIHandler(nil)
		r.POST("/ai/analyze", h.Analyze)

		req := httptest.NewRequest(http.MethodPost, "/ai/analyze", bytes.NewBufferString(`{"message":"分析账单"}`))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusServiceUnavailable {
			t.Fatalf("expected 503, got %d", w.Code)
		}
	})

	t.Run("analyzes bills via Advisor interface", func(t *testing.T) {
		r := gin.New()
		h := NewAIHandler(&stubAdvisor{reply: "本月餐饮支出占比 75%，建议减少夜宵。"})
		r.POST("/ai/analyze", h.Analyze)

		payload := `{"message":"帮我分析本月消费","transactions":[{"tx_type":"expense","amount_cents":4500,"occurred_at":"2026-12-02T23:00:00Z"}]}`
		req := httptest.NewRequest(http.MethodPost, "/ai/analyze", bytes.NewBufferString(payload))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
		}
		var resp dto.BillAnalyzeResponse
		if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
			t.Fatalf("unmarshal failed: %v", err)
		}
		if resp.Reply == "" {
			t.Fatal("expected non-empty reply")
		}
	})
}
