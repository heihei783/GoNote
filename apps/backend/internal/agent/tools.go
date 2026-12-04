package agent

import (
	"context"
	"fmt"
	"math"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/cloudwego/eino/components/tool"
	"github.com/cloudwego/eino/components/tool/utils"
	"github.com/google/uuid"

	"gonote/internal/dto"
)

type SummarizeInput struct {
	Month string `json:"month,omitempty" jsonschema:"description=Optional YYYY-MM filter; omit to summarize all provided transactions"`
}

type CategoryStat struct {
	Category   string  `json:"category"`
	TotalYuan  string  `json:"total_yuan"`
	Count      int     `json:"count"`
	Percentage float64 `json:"percentage"`
}

type SummarizeOutput struct {
	Scope            string         `json:"scope"`
	TotalIncomeYuan  string         `json:"total_income_yuan"`
	TotalExpenseYuan string         `json:"total_expense_yuan"`
	NetYuan          string         `json:"net_yuan"`
	TxCount          int            `json:"tx_count"`
	TopCategories    []CategoryStat `json:"top_expense_categories"`
}

// SummarizeSpending computes exact totals and category breakdown using integer cents.
func SummarizeSpending(txs []dto.BillTransactionInput, month string) SummarizeOutput {
	var incomeCents, expenseCents int64
	var txCount int
	catTotals := make(map[string]int64)
	catCounts := make(map[string]int)

	for _, tx := range txs {
		if month != "" && len(tx.OccurredAt) >= 7 && tx.OccurredAt[:7] != month {
			continue
		}
		txCount++
		if tx.TxType == "income" {
			incomeCents += tx.AmountCents
			continue
		}
		expenseCents += tx.AmountCents
		cat := tx.CategoryName
		if cat == "" {
			cat = "未分类"
		}
		catTotals[cat] += tx.AmountCents
		catCounts[cat]++
	}

	stats := make([]CategoryStat, 0, len(catTotals))
	for cat, total := range catTotals {
		pct := 0.0
		if expenseCents > 0 {
			pct = math.Round((float64(total)/float64(expenseCents))*1000) / 10
		}
		stats = append(stats, CategoryStat{
			Category:   cat,
			TotalYuan:  formatCents(total),
			Count:      catCounts[cat],
			Percentage: pct,
		})
	}
	sort.Slice(stats, func(i, j int) bool {
		return catTotals[stats[i].Category] > catTotals[stats[j].Category]
	})

	scope := "all"
	if month != "" {
		scope = month
	}

	return SummarizeOutput{
		Scope:            scope,
		TotalIncomeYuan:  formatCents(incomeCents),
		TotalExpenseYuan: formatCents(expenseCents),
		NetYuan:          formatCents(incomeCents - expenseCents),
		TxCount:          txCount,
		TopCategories:    stats,
	}
}

type QueryTxInput struct {
	Month    string `json:"month,omitempty" jsonschema:"description=Optional YYYY-MM filter"`
	Category string `json:"category,omitempty" jsonschema:"description=Optional category name filter"`
	Keyword  string `json:"keyword,omitempty" jsonschema:"description=Optional keyword to match merchant or note"`
	TxType   string `json:"tx_type,omitempty" jsonschema:"description=Optional expense or income filter"`
	Limit    int    `json:"limit,omitempty" jsonschema:"description=Max items to return (default 10, max 20)"`
}

type TxItemOutput struct {
	OccurredAt string `json:"occurred_at"`
	TxType     string `json:"tx_type"`
	AmountYuan string `json:"amount_yuan"`
	Category   string `json:"category"`
	Account    string `json:"account"`
	Merchant   string `json:"merchant"`
	Note       string `json:"note"`
}

type QueryTxOutput struct {
	MatchedCount int            `json:"matched_count"`
	Items        []TxItemOutput `json:"items"`
}

// QueryTransactions filters local bills on demand with a strict Top-K cap to protect context window.
func QueryTransactions(txs []dto.BillTransactionInput, in QueryTxInput) QueryTxOutput {
	limit := in.Limit
	if limit <= 0 {
		limit = 10
	}
	if limit > 20 {
		limit = 20
	}
	kw := strings.ToLower(strings.TrimSpace(in.Keyword))
	cat := strings.ToLower(strings.TrimSpace(in.Category))

	var matched []TxItemOutput
	totalMatched := 0
	for _, tx := range txs {
		if in.Month != "" && len(tx.OccurredAt) >= 7 && tx.OccurredAt[:7] != in.Month {
			continue
		}
		if in.TxType != "" && tx.TxType != in.TxType {
			continue
		}
		if cat != "" && !strings.Contains(strings.ToLower(tx.CategoryName), cat) {
			continue
		}
		if kw != "" {
			hay := strings.ToLower(tx.Merchant + " " + tx.Note + " " + tx.CategoryName)
			if !strings.Contains(hay, kw) {
				continue
			}
		}
		totalMatched++
		if len(matched) < limit {
			matched = append(matched, TxItemOutput{
				OccurredAt: tx.OccurredAt,
				TxType:     tx.TxType,
				AmountYuan: formatCents(tx.AmountCents),
				Category:   tx.CategoryName,
				Account:    tx.AccountName,
				Merchant:   tx.Merchant,
				Note:       tx.Note,
			})
		}
	}

	return QueryTxOutput{
		MatchedCount: totalMatched,
		Items:        matched,
	}
}

type PatternInput struct{}

type MerchantStat struct {
	Merchant  string `json:"merchant"`
	TotalYuan string `json:"total_yuan"`
	Count     int    `json:"count"`
}

type PatternOutput struct {
	LateNightExpenseCount int            `json:"late_night_expense_count"`
	WeekendExpenseYuan    string         `json:"weekend_expense_yuan"`
	WeekdayExpenseYuan    string         `json:"weekday_expense_yuan"`
	TopMerchants          []MerchantStat `json:"top_merchants"`
	RecentNotes           []string       `json:"recent_notes"`
}

// DetectPatterns extracts behavioral signals (late-night orders, weekend vs weekday, notes) for life-status insights.
func DetectPatterns(txs []dto.BillTransactionInput) PatternOutput {
	var lateNightCount int
	var weekendCents, weekdayCents int64
	merchantTotals := make(map[string]int64)
	merchantCounts := make(map[string]int)
	var notes []string

	for _, tx := range txs {
		if tx.Note != "" && len(notes) < 15 {
			notes = append(notes, fmt.Sprintf("[%s %s ¥%s] %s", tx.OccurredAt[:min(10, len(tx.OccurredAt))], tx.CategoryName, formatCents(tx.AmountCents), tx.Note))
		}
		if tx.TxType != "expense" {
			continue
		}

		if t, err := time.Parse(time.RFC3339, tx.OccurredAt); err == nil {
			h := t.Hour()
			if h >= 22 || h < 5 {
				lateNightCount++
			}
			wd := t.Weekday()
			if wd == time.Saturday || wd == time.Sunday {
				weekendCents += tx.AmountCents
			} else {
				weekdayCents += tx.AmountCents
			}
		}

		if tx.Merchant != "" {
			merchantTotals[tx.Merchant] += tx.AmountCents
			merchantCounts[tx.Merchant]++
		}
	}

	merchants := make([]MerchantStat, 0, len(merchantTotals))
	for m, total := range merchantTotals {
		merchants = append(merchants, MerchantStat{
			Merchant:  m,
			TotalYuan: formatCents(total),
			Count:     merchantCounts[m],
		})
	}
	sort.Slice(merchants, func(i, j int) bool {
		return merchantTotals[merchants[i].Merchant] > merchantTotals[merchants[j].Merchant]
	})
	if len(merchants) > 5 {
		merchants = merchants[:5]
	}

	return PatternOutput{
		LateNightExpenseCount: lateNightCount,
		WeekendExpenseYuan:    formatCents(weekendCents),
		WeekdayExpenseYuan:    formatCents(weekdayCents),
		TopMerchants:          merchants,
		RecentNotes:           notes,
	}
}

type SearchNotesInput struct {
	Keyword string `json:"keyword,omitempty" jsonschema:"description=Optional keyword to search in note title or content"`
	Tag     string `json:"tag,omitempty" jsonschema:"description=Optional tag name filter"`
	Limit   int    `json:"limit,omitempty" jsonschema:"description=Max notes to return (default 5, max 10)"`
}

type NoteSummaryOutput struct {
	ID        string   `json:"id"`
	Title     string   `json:"title"`
	Tags      []string `json:"tags"`
	Snippet   string   `json:"snippet"`
	UpdatedAt string   `json:"updated_at"`
}

type SearchNotesOutput struct {
	TotalNotes int                 `json:"total_notes"`
	Results    []NoteSummaryOutput `json:"results"`
}

// SearchNotes searches private user notes on demand, returning concise snippets.
func SearchNotes(notes []dto.NoteContextInput, in SearchNotesInput) SearchNotesOutput {
	limit := in.Limit
	if limit <= 0 {
		limit = 5
	}
	if limit > 10 {
		limit = 10
	}
	kw := strings.ToLower(strings.TrimSpace(in.Keyword))
	tagFilter := strings.ToLower(strings.TrimSpace(in.Tag))

	var results []NoteSummaryOutput
	for _, n := range notes {
		if tagFilter != "" {
			hasTag := false
			for _, tg := range n.Tags {
				if strings.Contains(strings.ToLower(tg), tagFilter) {
					hasTag = true
					break
				}
			}
			if !hasTag {
				continue
			}
		}
		if kw != "" {
			hay := strings.ToLower(n.Title + " " + n.Content)
			if !strings.Contains(hay, kw) {
				continue
			}
		}

		snippet := n.Content
		runes := []rune(snippet)
		if len(runes) > 160 {
			snippet = string(runes[:160]) + "..."
		}
		results = append(results, NoteSummaryOutput{
			ID:        n.ID,
			Title:     n.Title,
			Tags:      n.Tags,
			Snippet:   snippet,
			UpdatedAt: n.UpdatedAt,
		})
		if len(results) >= limit {
			break
		}
	}

	return SearchNotesOutput{
		TotalNotes: len(notes),
		Results:    results,
	}
}

type GetNoteDetailInput struct {
	NoteID string `json:"note_id,omitempty" jsonschema:"description=The note ID returned by search_notes"`
	Title  string `json:"title,omitempty" jsonschema:"description=Fallback exact or partial note title"`
}

type NoteDetailOutput struct {
	Found     bool     `json:"found"`
	ID        string   `json:"id,omitempty"`
	Title     string   `json:"title,omitempty"`
	Tags      []string `json:"tags,omitempty"`
	Content   string   `json:"content,omitempty"`
	UpdatedAt string   `json:"updated_at,omitempty"`
}

// GetNoteDetail retrieves the full content of a specific private note.
func GetNoteDetail(notes []dto.NoteContextInput, in GetNoteDetailInput) NoteDetailOutput {
	titleQuery := strings.ToLower(strings.TrimSpace(in.Title))
	for _, n := range notes {
		if (in.NoteID != "" && n.ID == in.NoteID) ||
			(titleQuery != "" && strings.Contains(strings.ToLower(n.Title), titleQuery)) {
			content := n.Content
			runes := []rune(content)
			if len(runes) > 2000 {
				content = string(runes[:2000]) + "...(已截断)"
			}
			return NoteDetailOutput{
				Found:     true,
				ID:        n.ID,
				Title:     n.Title,
				Tags:      n.Tags,
				Content:   content,
				UpdatedAt: n.UpdatedAt,
			}
		}
	}
	return NoteDetailOutput{Found: false}
}

// ActionCollector gathers proposed write operations during a single Agent run.
type ActionCollector struct {
	mu      sync.Mutex
	actions []dto.PendingActionDTO
}

func (c *ActionCollector) Add(actionType, summary string, payload map[string]any) dto.PendingActionDTO {
	c.mu.Lock()
	defer c.mu.Unlock()
	act := dto.PendingActionDTO{
		ID:      uuid.NewString(),
		Type:    actionType,
		Summary: summary,
		Payload: payload,
	}
	c.actions = append(c.actions, act)
	return act
}

func (c *ActionCollector) List() []dto.PendingActionDTO {
	c.mu.Lock()
	defer c.mu.Unlock()
	out := make([]dto.PendingActionDTO, len(c.actions))
	copy(out, c.actions)
	return out
}

type CreateTxToolInput struct {
	TxType       string  `json:"tx_type" jsonschema:"required,enum=expense,enum=income,description=Transaction type: expense or income"`
	AmountYuan   float64 `json:"amount_yuan" jsonschema:"required,description=Amount in RMB yuan (e.g. 38.5)"`
	CategoryName string  `json:"category_name,omitempty" jsonschema:"description=Category name such as 餐饮美食, 交通出行, 日用购物, 工资薪酬"`
	AccountName  string  `json:"account_name,omitempty" jsonschema:"description=Account name such as 微信钱包, 支付宝, 现金"`
	Merchant     string  `json:"merchant,omitempty" jsonschema:"description=Merchant or short summary"`
	Note         string  `json:"note,omitempty" jsonschema:"description=Optional note"`
}

type DeleteTxToolInput struct {
	TransactionID string `json:"transaction_id" jsonschema:"required,description=ID of the transaction to delete"`
	Reason        string `json:"reason,omitempty" jsonschema:"description=Brief reason for deletion"`
}

type CreateNoteToolInput struct {
	Title   string   `json:"title" jsonschema:"required,description=Note title"`
	Content string   `json:"content" jsonschema:"required,description=Note content (plain text or simple HTML)"`
	Tags    []string `json:"tags,omitempty" jsonschema:"description=Optional tag names"`
}

type UpdateNoteToolInput struct {
	NoteID  string `json:"note_id,omitempty" jsonschema:"description=Target note ID from search_notes"`
	Title   string `json:"title,omitempty" jsonschema:"description=Updated title (or existing title to match)"`
	Content string `json:"content" jsonschema:"required,description=Updated or polished note content"`
}

type ActionToolOutput struct {
	Queued  bool   `json:"queued"`
	Summary string `json:"summary"`
}

func buildPrivateDataTools(
	txs []dto.BillTransactionInput,
	notes []dto.NoteContextInput,
	writePolicy string,
	collector *ActionCollector,
) ([]tool.BaseTool, error) {
	sumTool, err := utils.InferTool(
		"summarize_spending",
		"Summarize user income, expenses, net balance, and category breakdown from their local bill records.",
		func(_ context.Context, input SummarizeInput) (SummarizeOutput, error) {
			return SummarizeSpending(txs, input.Month), nil
		},
	)
	if err != nil {
		return nil, err
	}

	queryTxTool, err := utils.InferTool(
		"query_transactions",
		"Query specific bill transactions filtered by month, category, keyword, or type (expense/income).",
		func(_ context.Context, input QueryTxInput) (QueryTxOutput, error) {
			return QueryTransactions(txs, input), nil
		},
	)
	if err != nil {
		return nil, err
	}

	patTool, err := utils.InferTool(
		"detect_spending_patterns",
		"Detect behavioral patterns such as late-night expenses, weekend vs weekday spending, top merchants, and recent transaction notes.",
		func(_ context.Context, _ PatternInput) (PatternOutput, error) {
			return DetectPatterns(txs), nil
		},
	)
	if err != nil {
		return nil, err
	}

	searchNotesTool, err := utils.InferTool(
		"search_notes",
		"Search the user's private local notes by keyword or tag, returning matching titles and snippets.",
		func(_ context.Context, input SearchNotesInput) (SearchNotesOutput, error) {
			return SearchNotes(notes, input), nil
		},
	)
	if err != nil {
		return nil, err
	}

	getNoteTool, err := utils.InferTool(
		"get_note_detail",
		"Read the full content of a specific private note by note_id or title.",
		func(_ context.Context, input GetNoteDetailInput) (NoteDetailOutput, error) {
			return GetNoteDetail(notes, input), nil
		},
	)
	if err != nil {
		return nil, err
	}

	tools := []tool.BaseTool{sumTool, queryTxTool, patTool, searchNotesTool, getNoteTool}

	if writePolicy == "readonly" || collector == nil {
		return tools, nil
	}

	createTxTool, err := utils.InferTool(
		"create_transaction",
		"Propose recording a new expense or income transaction from natural language.",
		func(_ context.Context, in CreateTxToolInput) (ActionToolOutput, error) {
			cents := int64(math.Round(in.AmountYuan * 100))
			if cents <= 0 {
				return ActionToolOutput{Queued: false, Summary: "金额必须大于 0"}, nil
			}
			kindLabel := "支出"
			if in.TxType == "income" {
				kindLabel = "收入"
			}
			summary := fmt.Sprintf("记一笔%s ¥%.2f（%s · %s）", kindLabel, in.AmountYuan, orDefault(in.CategoryName, "未分类"), orDefault(in.AccountName, "默认账户"))
			collector.Add("create_transaction", summary, map[string]any{
				"tx_type":       in.TxType,
				"amount_cents":  cents,
				"category_name": in.CategoryName,
				"account_name":  in.AccountName,
				"merchant":      in.Merchant,
				"note":          in.Note,
			})
			return ActionToolOutput{Queued: true, Summary: summary}, nil
		},
	)
	if err != nil {
		return nil, err
	}

	deleteTxTool, err := utils.InferTool(
		"delete_transaction",
		"Propose deleting a specific transaction by its ID.",
		func(_ context.Context, in DeleteTxToolInput) (ActionToolOutput, error) {
			summary := fmt.Sprintf("删除账单（ID: %s）", in.TransactionID)
			collector.Add("delete_transaction", summary, map[string]any{
				"transaction_id": in.TransactionID,
				"reason":         in.Reason,
			})
			return ActionToolOutput{Queued: true, Summary: summary}, nil
		},
	)
	if err != nil {
		return nil, err
	}

	createNoteTool, err := utils.InferTool(
		"create_note",
		"Propose creating a new local note.",
		func(_ context.Context, in CreateNoteToolInput) (ActionToolOutput, error) {
			summary := fmt.Sprintf("新建笔记《%s》", in.Title)
			collector.Add("create_note", summary, map[string]any{
				"title":   in.Title,
				"content": in.Content,
				"tags":    in.Tags,
			})
			return ActionToolOutput{Queued: true, Summary: summary}, nil
		},
	)
	if err != nil {
		return nil, err
	}

	updateNoteTool, err := utils.InferTool(
		"update_note",
		"Propose updating or polishing an existing local note.",
		func(_ context.Context, in UpdateNoteToolInput) (ActionToolOutput, error) {
			summary := fmt.Sprintf("更新/润色笔记《%s》", orDefault(in.Title, in.NoteID))
			collector.Add("update_note", summary, map[string]any{
				"note_id": in.NoteID,
				"title":   in.Title,
				"content": in.Content,
			})
			return ActionToolOutput{Queued: true, Summary: summary}, nil
		},
	)
	if err != nil {
		return nil, err
	}

	return append(tools, createTxTool, deleteTxTool, createNoteTool, updateNoteTool), nil
}

func orDefault(v, fallback string) string {
	if strings.TrimSpace(v) != "" {
		return v
	}
	return fallback
}

func formatCents(cents int64) string {
	sign := ""
	if cents < 0 {
		sign = "-"
		cents = -cents
	}
	return fmt.Sprintf("%s%d.%02d", sign, cents/100, cents%100)
}
