package agent

import (
	"testing"

	"gonote/internal/dto"
)

func TestSummarizeSpendingAndDetectPatterns(t *testing.T) {
	txs := []dto.BillTransactionInput{
		{
			ID:           "1",
			CategoryName: "工资薪酬",
			TxType:       "income",
			AmountCents:  1000000, // 10000.00
			OccurredAt:   "2026-12-01T10:00:00Z",
		},
		{
			ID:           "2",
			CategoryName: "餐饮美食",
			TxType:       "expense",
			AmountCents:  4500, // 45.00
			Merchant:     "夜宵烧烤",
			Note:         "加班太晚了",
			OccurredAt:   "2026-12-02T23:15:00Z", // late night
		},
		{
			ID:           "3",
			CategoryName: "交通出行",
			TxType:       "expense",
			AmountCents:  1500, // 15.00
			Merchant:     "地铁",
			OccurredAt:   "2026-12-05T14:00:00Z", // Saturday
		},
	}

	sum := SummarizeSpending(txs, "2026-12")
	if sum.TotalIncomeYuan != "10000.00" {
		t.Errorf("expected income 10000.00, got %s", sum.TotalIncomeYuan)
	}
	if sum.TotalExpenseYuan != "60.00" {
		t.Errorf("expected expense 60.00, got %s", sum.TotalExpenseYuan)
	}
	if sum.NetYuan != "9940.00" {
		t.Errorf("expected net 9940.00, got %s", sum.NetYuan)
	}
	if len(sum.TopCategories) != 2 || sum.TopCategories[0].Category != "餐饮美食" {
		t.Fatalf("unexpected category breakdown: %+v", sum.TopCategories)
	}

	pat := DetectPatterns(txs)
	if pat.LateNightExpenseCount != 1 {
		t.Errorf("expected 1 late-night expense, got %d", pat.LateNightExpenseCount)
	}
	if pat.WeekendExpenseYuan != "15.00" || pat.WeekdayExpenseYuan != "45.00" {
		t.Errorf("unexpected weekend/weekday split: %s / %s", pat.WeekendExpenseYuan, pat.WeekdayExpenseYuan)
	}
	if len(pat.RecentNotes) != 1 {
		t.Errorf("expected 1 recent note, got %d", len(pat.RecentNotes))
	}

	q := QueryTransactions(txs, QueryTxInput{Keyword: "烧烤"})
	if q.MatchedCount != 1 || len(q.Items) != 1 || q.Items[0].AmountYuan != "45.00" {
		t.Fatalf("unexpected QueryTransactions result: %+v", q)
	}

	notes := []dto.NoteContextInput{
		{ID: "n1", Title: "加班复盘", Tags: []string{"工作"}, Content: "最近项目上线经常加班到晚上11点", UpdatedAt: "2026-12-02"},
		{ID: "n2", Title: "周末书单", Tags: []string{"阅读"}, Content: "重读原则", UpdatedAt: "2026-12-01"},
	}
	sn := SearchNotes(notes, SearchNotesInput{Keyword: "加班"})
	if len(sn.Results) != 1 || sn.Results[0].ID != "n1" {
		t.Fatalf("unexpected SearchNotes result: %+v", sn)
	}
	nd := GetNoteDetail(notes, GetNoteDetailInput{NoteID: "n1"})
	if !nd.Found || nd.Title != "加班复盘" {
		t.Fatalf("unexpected GetNoteDetail result: %+v", nd)
	}
}
