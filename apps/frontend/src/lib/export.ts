import type { LedgerTransaction, MonthlySummary } from '../types';

export function formatCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Generates an RFC-4180 CSV with UTF-8 BOM so Excel opens Chinese headers/cells cleanly.
 */
export function transactionsToCSV(transactions: LedgerTransaction[]): string {
  const headers = ['日期', '类型', '分类', '账户', '金额(元)', '商户/摘要', '备注'];
  const lines = [headers.join(',')];

  for (const tx of transactions) {
    const row = [
      tx.occurred_at.slice(0, 19).replace('T', ' '),
      tx.tx_type === 'income' ? '收入' : '支出',
      tx.category_name ?? '未分类',
      tx.account_name ?? '',
      formatCents(tx.amount_cents),
      tx.merchant ?? '',
      tx.note ?? '',
    ].map((cell) => escapeCsvCell(String(cell)));
    lines.push(row.join(','));
  }

  return '\uFEFF' + lines.join('\r\n');
}

export interface LedgerExportBundle {
  exported_at: string;
  schema_version: number;
  summary?: MonthlySummary;
  transactions: LedgerTransaction[];
}

/**
 * Generates a structured JSON export bundle suitable both for local backup and
 * for future Go + Eino AI Agent bill analysis.
 */
export function transactionsToJSON(
  transactions: LedgerTransaction[],
  summary?: MonthlySummary,
): string {
  const bundle: LedgerExportBundle = {
    exported_at: new Date().toISOString(),
    schema_version: 2,
    summary,
    transactions,
  };
  return JSON.stringify(bundle, null, 2);
}

export function triggerBrowserDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
