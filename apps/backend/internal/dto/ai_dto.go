package dto

// BillTransactionInput represents a single local transaction sent from the mobile SQLite vault for AI analysis.
type BillTransactionInput struct {
	ID           string `json:"id"`
	AccountName  string `json:"account_name"`
	CategoryName string `json:"category_name"`
	TxType       string `json:"tx_type" binding:"required,oneof=expense income"`
	AmountCents  int64  `json:"amount_cents" binding:"required,gt=0"`
	Merchant     string `json:"merchant"`
	Note         string `json:"note"`
	OccurredAt   string `json:"occurred_at" binding:"required"`
}

// NoteContextInput represents a local private note accessible to the Agent via tools.
type NoteContextInput struct {
	ID        string   `json:"id"`
	Title     string   `json:"title"`
	Tags      []string `json:"tags"`
	Content   string   `json:"content"`
	UpdatedAt string   `json:"updated_at"`
}

// ModelConfigDTO allows the open-source local app to supply its own LLM provider/key/endpoint.
type ModelConfigDTO struct {
	Provider string `json:"provider" binding:"omitempty,oneof=openai anthropic"`
	APIKey   string `json:"api_key"`
	BaseURL  string `json:"base_url"`
	Model    string `json:"model"`
}

// ChatMessageDTO represents one turn in the conversation history.
type ChatMessageDTO struct {
	Role    string `json:"role" binding:"required,oneof=user assistant"`
	Content string `json:"content" binding:"required"`
}

// BillChatRequest is the payload for both /ai/analyze and /ai/chat (SSE).
type BillChatRequest struct {
	Message          string                 `json:"message" binding:"required,max=4000"`
	History          []ChatMessageDTO       `json:"history"`
	Transactions     []BillTransactionInput `json:"transactions"`
	Notes            []NoteContextInput     `json:"notes"`
	PersonaPrompt    string                 `json:"persona_prompt" binding:"max=1000"`
	LongTermMemories []string               `json:"long_term_memories"`
	WritePolicy      string                 `json:"write_policy" binding:"omitempty,oneof=readonly confirm auto"`
	ModelConfig      *ModelConfigDTO        `json:"model_config"`
}

// PendingActionDTO represents a data modification proposed by the AI Agent for client execution/confirmation.
type PendingActionDTO struct {
	ID      string         `json:"id"`
	Type    string         `json:"type"`
	Summary string         `json:"summary"`
	Payload map[string]any `json:"payload"`
}

// BillAnalyzeResponse is returned by /api/v1/ai/analyze.
type BillAnalyzeResponse struct {
	Reply   string             `json:"reply"`
	Actions []PendingActionDTO `json:"actions,omitempty"`
}
