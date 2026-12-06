package agent

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/cloudwego/eino-ext/components/model/claude"
	"github.com/cloudwego/eino-ext/components/model/openai"
	"github.com/cloudwego/eino/components/model"
	"github.com/cloudwego/eino/compose"
	"github.com/cloudwego/eino/flow/agent/react"
	"github.com/cloudwego/eino/schema"

	"gonote/config"
	"gonote/internal/dto"
)

const baseAdvisorPrompt = `你是本地开源记账与笔记应用 GoNote 的个人财务与生活洞察助手。
工作准则：
1. 当用户询问账单、消费、预算或近期笔记内容时，必须主动调用工具获取精确数据（切勿自己心算金额或编造不存在的账单/笔记）。
2. 回答使用中文，金额以元为单位，建议具体可落地。`

const defaultPersonaPrompt = `回答风格：温柔、体贴、有条理，像一位懂理财的好朋友，先肯定做得好的地方，再温和提出改进建议。`

const maxHistoryMessages = 10

// ErrMissingAPIKey indicates neither request-level nor server-level LLM API key was provided.
var ErrMissingAPIKey = errors.New("LLM API key is not configured; please set it in App Settings or backend .env")

// Advisor defines the AI financial assistant capability backed by Eino.
type Advisor interface {
	Analyze(ctx context.Context, req dto.BillChatRequest) (string, []dto.PendingActionDTO, error)
	StreamChat(ctx context.Context, req dto.BillChatRequest) (*schema.StreamReader[*schema.Message], func() []dto.PendingActionDTO, error)
}

type EinoAdvisor struct {
	defaultCfg *config.Config
}

// NewEinoAdvisor initializes an EinoAdvisor with optional server-level default model configuration.
func NewEinoAdvisor(cfg *config.Config) *EinoAdvisor {
	return &EinoAdvisor{defaultCfg: cfg}
}

func (a *EinoAdvisor) resolveChatModel(ctx context.Context, override *dto.ModelConfigDTO) (model.ToolCallingChatModel, error) {
	provider := strings.ToLower(strings.TrimSpace(a.defaultCfg.LLMProvider))
	apiKey := a.defaultCfg.LLMAPIKey
	baseURL := a.defaultCfg.LLMBaseURL
	modelName := a.defaultCfg.LLMModel

	if override != nil {
		if override.Provider != "" {
			provider = strings.ToLower(strings.TrimSpace(override.Provider))
		}
		if override.APIKey != "" {
			apiKey = override.APIKey
		}
		if override.BaseURL != "" {
			baseURL = override.BaseURL
		}
		if override.Model != "" {
			modelName = override.Model
		}
	}

	if apiKey == "" {
		return nil, ErrMissingAPIKey
	}

	switch provider {
	case "anthropic":
		if modelName == "" {
			modelName = "claude-sonnet-5.5"
		}
		cfg := &claude.Config{
			APIKey:    apiKey,
			Model:     modelName,
			MaxTokens: 2048,
		}
		if baseURL != "" {
			cfg.BaseURL = &baseURL
		}
		return claude.NewChatModel(ctx, cfg)
	default: // "openai" or OpenAI-compatible (DeepSeek, Qwen, Moonshot, Gemini, GLM)
		if modelName == "" {
			modelName = "deepseek-flash"
		}
		return openai.NewChatModel(ctx, &openai.ChatModelConfig{
			APIKey:  apiKey,
			BaseURL: baseURL,
			Model:   modelName,
		})
	}
}

func (a *EinoAdvisor) buildAgent(ctx context.Context, req dto.BillChatRequest) (*react.Agent, *ActionCollector, error) {
	chatModel, err := a.resolveChatModel(ctx, req.ModelConfig)
	if err != nil {
		return nil, nil, err
	}

	collector := &ActionCollector{}
	policy := req.WritePolicy
	if policy == "" {
		policy = "confirm"
	}

	tools, err := buildPrivateDataTools(req.Transactions, req.Notes, policy, collector)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to build Eino private data tools: %w", err)
	}

	ag, err := react.NewAgent(ctx, &react.AgentConfig{
		ToolCallingModel: chatModel,
		ToolsConfig: compose.ToolsNodeConfig{
			Tools: tools,
		},
		// Context window sliding + compaction: keep system message and the latest window of turns.
		MessageRewriter: compactContextWindow,
		MaxStep:         10,
	})
	if err != nil {
		return nil, nil, err
	}
	return ag, collector, nil
}

// compactContextWindow preserves the system prompt and caps older history to stay within token budget.
func compactContextWindow(_ context.Context, msgs []*schema.Message) []*schema.Message {
	if len(msgs) <= maxHistoryMessages+1 {
		return msgs
	}
	var sysMsgs []*schema.Message
	var rest []*schema.Message
	for _, m := range msgs {
		if m.Role == schema.System {
			sysMsgs = append(sysMsgs, m)
		} else {
			rest = append(rest, m)
		}
	}
	if len(rest) <= maxHistoryMessages {
		return msgs
	}

	// Keep the most recent maxHistoryMessages turns; drop oldest turns safely at message boundary.
	recent := rest[len(rest)-maxHistoryMessages:]
	out := make([]*schema.Message, 0, len(sysMsgs)+len(recent))
	out = append(out, sysMsgs...)
	out = append(out, recent...)
	return out
}

func buildSystemPrompt(req dto.BillChatRequest) string {
	var sb strings.Builder
	sb.WriteString(baseAdvisorPrompt)
	sb.WriteString("\n\n【角色与回答风格】\n")
	if strings.TrimSpace(req.PersonaPrompt) != "" {
		sb.WriteString(strings.TrimSpace(req.PersonaPrompt))
	} else {
		sb.WriteString(defaultPersonaPrompt)
	}

	if len(req.LongTermMemories) > 0 {
		sb.WriteString("\n\n【长期记忆（关于用户的已知习惯与偏好）】\n")
		for _, mem := range req.LongTermMemories {
			if m := strings.TrimSpace(mem); m != "" {
				sb.WriteString("- ")
				sb.WriteString(m)
				sb.WriteString("\n")
			}
		}
	}

	sb.WriteString("\n【数据修改权限】\n")
	switch req.WritePolicy {
	case "readonly":
		sb.WriteString("当前为完全只读限制模式，你只能查询和分析数据，无法修改任何账单或笔记。")
	case "auto":
		sb.WriteString("当前为自动执行模式，当用户要求记账、删账或润色/新建笔记时，请直接调用对应写入工具，客户端会自动保存。")
	default:
		sb.WriteString("当前为手动确认模式，当用户要求记账、删账或润色/新建笔记时，请调用对应写入工具生成待确认操作，并向用户说明等待其点击确认。")
	}
	return sb.String()
}

func buildMessages(req dto.BillChatRequest) []*schema.Message {
	msgs := make([]*schema.Message, 0, len(req.History)+2)
	msgs = append(msgs, schema.SystemMessage(buildSystemPrompt(req)))
	for _, h := range req.History {
		if h.Role == "assistant" {
			msgs = append(msgs, schema.AssistantMessage(h.Content, nil))
		} else {
			msgs = append(msgs, schema.UserMessage(h.Content))
		}
	}
	msgs = append(msgs, schema.UserMessage(req.Message))
	return msgs
}

func (a *EinoAdvisor) Analyze(ctx context.Context, req dto.BillChatRequest) (string, []dto.PendingActionDTO, error) {
	ag, collector, err := a.buildAgent(ctx, req)
	if err != nil {
		return "", nil, err
	}
	reply, err := ag.Generate(ctx, buildMessages(req))
	if err != nil {
		return "", nil, err
	}
	return reply.Content, collector.List(), nil
}

func (a *EinoAdvisor) StreamChat(ctx context.Context, req dto.BillChatRequest) (*schema.StreamReader[*schema.Message], func() []dto.PendingActionDTO, error) {
	ag, collector, err := a.buildAgent(ctx, req)
	if err != nil {
		return nil, nil, err
	}
	stream, err := ag.Stream(ctx, buildMessages(req))
	if err != nil {
		return nil, nil, err
	}
	return stream, collector.List, nil
}
