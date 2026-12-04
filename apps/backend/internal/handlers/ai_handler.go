package handlers

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"

	"github.com/gin-gonic/gin"

	"gonote/internal/agent"
	"gonote/internal/dto"
)

type AIHandler struct {
	advisor agent.Advisor
}

func NewAIHandler(advisor agent.Advisor) *AIHandler {
	return &AIHandler{advisor: advisor}
}

// Analyze handles non-streaming bill analysis & advice requests.
func (h *AIHandler) Analyze(c *gin.Context) {
	if h.advisor == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "AI advisor is not configured (missing LLM_API_KEY)"})
		return
	}

	var req dto.BillChatRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	reply, actions, err := h.advisor.Analyze(c.Request.Context(), req)
	if err != nil {
		if errors.Is(err, agent.ErrMissingAPIKey) {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("AI analysis failed: %v", err)})
		return
	}

	c.JSON(http.StatusOK, dto.BillAnalyzeResponse{
		Reply:   reply,
		Actions: actions,
	})
}

// StreamChat handles Server-Sent Events (SSE) streaming chat with the Eino financial agent.
func (h *AIHandler) StreamChat(c *gin.Context) {
	if h.advisor == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "AI advisor is not configured (missing LLM_API_KEY)"})
		return
	}

	var req dto.BillChatRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	stream, getActions, err := h.advisor.StreamChat(c.Request.Context(), req)
	if err != nil {
		if errors.Is(err, agent.ErrMissingAPIKey) {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("AI stream failed: %v", err)})
		return
	}
	defer stream.Close()

	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")

	c.Stream(func(w io.Writer) bool {
		msg, err := stream.Recv()
		if err != nil {
			if errors.Is(err, io.EOF) {
				if getActions != nil {
					if actions := getActions(); len(actions) > 0 {
						payload, _ := json.Marshal(gin.H{"actions": actions})
						_, _ = fmt.Fprintf(w, "data: %s\n\n", payload)
					}
				}
				_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
				return false
			}
			errPayload, _ := json.Marshal(gin.H{"error": err.Error()})
			_, _ = fmt.Fprintf(w, "data: %s\n\n", errPayload)
			return false
		}

		if msg != nil && msg.Content != "" {
			payload, _ := json.Marshal(gin.H{"delta": msg.Content})
			_, _ = fmt.Fprintf(w, "data: %s\n\n", payload)
		}
		return true
	})
}
