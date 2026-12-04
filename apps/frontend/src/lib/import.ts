import type { TransactionType } from '../types';

export interface ImportedTransactionItem {
  occurred_at: string;
  tx_type: TransactionType;
  category_name?: string;
  account_name?: string;
  amount_cents: number;
  merchant?: string;
  note?: string;
}

function parseCsvLine(line: string, delimiter = ','): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeAmountCents(raw: string): number {
  const cleaned = raw.replace(/[¥￥,\s]/g, '');
  const yuan = Number.parseFloat(cleaned);
  if (!Number.isFinite(yuan)) return 0;
  return Math.round(Math.abs(yuan) * 100);
}

function normalizeIsoDate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return new Date().toISOString();
  if (trimmed.includes('T')) return trimmed;
  if (trimmed.length >= 10) {
    const datePart = trimmed.slice(0, 10).replace(/\//g, '-');
    const timePart = trimmed.length >= 19 ? trimmed.slice(11, 19) : '12:00:00';
    return `${datePart}T${timePart}.000Z`;
  }
  return new Date().toISOString();
}

export function isSpreadsheetFilename(filename: string): boolean {
  const lower = filename.toLowerCase();
  return lower.endsWith('.xlsx') || lower.endsWith('.xls');
}

export async function parseImportedBillsAsync(
  filename: string,
  data: ArrayBuffer | Uint8Array | string,
): Promise<ImportedTransactionItem[]> {
  if (typeof data === 'string') {
    return parseImportedBills(filename, data);
  }

  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const isZipMagic = bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;

  if (isSpreadsheetFilename(filename) || isZipMagic) {
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(bytes, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) return [];
    const sheet = workbook.Sheets[firstSheetName];
    const csvText = XLSX.utils.sheet_to_csv(sheet);
    return parseImportedBills('sheet.csv', csvText);
  }

  const decoded = new TextDecoder('utf-8').decode(bytes);
  return parseImportedBills(filename, decoded);
}

export function parseImportedBills(filename: string, rawText: string): ImportedTransactionItem[] {
  const clean = rawText.replace(/^\uFEFF/, '').trim();
  if (!clean) return [];

  if (filename.toLowerCase().endsWith('.json') || clean.startsWith('{') || clean.startsWith('[')) {
    const parsed = JSON.parse(clean) as unknown;
    const list = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { transactions?: unknown[] }).transactions)
        ? (parsed as { transactions: unknown[] }).transactions
        : [];

    const items: ImportedTransactionItem[] = [];
    for (const row of list) {
      if (typeof row !== 'object' || row === null) continue;
      const r = row as Record<string, unknown>;
      const cents = Math.trunc(Number(r.amount_cents ?? 0));
      const txType: TransactionType = r.tx_type === 'income' ? 'income' : 'expense';
      if (!Number.isFinite(cents) || cents <= 0) continue;
      items.push({
        occurred_at: typeof r.occurred_at === 'string' && r.occurred_at ? r.occurred_at : new Date().toISOString(),
        tx_type: txType,
        category_name: typeof r.category_name === 'string' ? r.category_name : undefined,
        account_name: typeof r.account_name === 'string' ? r.account_name : undefined,
        amount_cents: cents,
        merchant: typeof r.merchant === 'string' ? r.merchant : undefined,
        note: typeof r.note === 'string' ? r.note : undefined,
      });
    }
    return items;
  }

  // CSV / TXT: detect delimiter and locate header row (supports GoNote CSV, WeChat/Alipay CSV, and TXT)
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length <= 1) return [];

  let headerIdx = 0;
  let delimiter = ',';
  for (let i = 0; i < Math.min(lines.length, 30); i++) {
    const line = lines[i];
    if (line.includes('\t') && !line.includes(',')) delimiter = '\t';
    if (
      (line.includes('日期') || line.includes('时间') || line.toLowerCase().includes('date')) &&
      (line.includes('金额') || line.toLowerCase().includes('amount'))
    ) {
      headerIdx = i;
      break;
    }
  }

  const headers = parseCsvLine(lines[headerIdx], delimiter).map((h) => h.toLowerCase());
  const findCol = (keywords: string[], fallback: number): number => {
    for (const kw of keywords) {
      const idx = headers.findIndex((h) => h.includes(kw));
      if (idx >= 0) return idx;
    }
    return fallback;
  };

  const dateCol = findCol(['日期', '交易时间', '时间', 'date'], 0);
  const typeCol = findCol(['收/支', '收支', '类型', 'type'], 1);
  const catCol = findCol(['分类', '交易类型', 'category'], 2);
  const acctCol = findCol(['账户', '支付方式', '收/付款方式', 'account'], 3);
  const amtCol = findCol(['金额', 'amount'], 4);
  const merchCol = findCol(['商户', '交易对方', '摘要', 'merchant'], 5);
  const noteCol = findCol(['备注', '商品', 'note'], 6);

  const items: ImportedTransactionItem[] = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i], delimiter);
    if (cols.length < 3) continue;

    const rawAmount = (cols[amtCol] ?? '').trim();
    const cents = normalizeAmountCents(rawAmount);
    if (cents <= 0) continue;

    const typeStr = (cols[typeCol] ?? '').trim();
    const catStr = (cols[catCol] ?? '').trim();
    const merchStr = (cols[merchCol] ?? '').trim();
    const noteStr = (cols[noteCol] ?? '').trim();

    if (isInternalTransfer(typeStr, catStr, merchStr, noteStr)) continue;

    const txType = inferTransactionType(typeStr, rawAmount, catStr, merchStr, noteStr);

    items.push({
      occurred_at: normalizeIsoDate(cols[dateCol] ?? ''),
      tx_type: txType,
      category_name: catStr && catStr !== '/' ? catStr : undefined,
      account_name: cols[acctCol] && cols[acctCol] !== '/' ? cols[acctCol] : undefined,
      amount_cents: cents,
      merchant: merchStr && merchStr !== '/' ? merchStr : undefined,
      note: noteStr && noteStr !== '/' ? noteStr : undefined,
    });
  }
  return items;
}

function isInternalTransfer(
  typeStr: string,
  catStr: string,
  merchStr: string,
  noteStr: string,
): boolean {
  const t = typeStr.trim();
  if (t.includes('不计收支') || t.includes('中性交易')) {
    return true;
  }

  const explicitIncomeOrExpense =
    t === '收入' ||
    t === '支出' ||
    t.toLowerCase() === 'income' ||
    t.toLowerCase() === 'expense';
  if (explicitIncomeOrExpense) {
    return false;
  }

  // When 收/支 is '/', '其他', '转账', or empty, self-transfers into Yu'ebao / Lingqiantong / bank
  // are internal fund movements, not external income or spending.
  const context = `${catStr} ${merchStr} ${noteStr}`;
  const isSelfWealthProduct =
    context.includes('余额宝') ||
    context.includes('零钱通') ||
    context.includes('零钱提现') ||
    context.includes('提现到银行卡');
  return isSelfWealthProduct;
}

function inferTransactionType(
  typeStr: string,
  rawAmount: string,
  catStr: string,
  merchStr: string,
  noteStr: string,
): TransactionType {
  const t = typeStr.toLowerCase();
  if (
    t === 'income' ||
    t === 'credit' ||
    t.includes('收入') ||
    t === '收' ||
    t.includes('转入') ||
    t.includes('收款') ||
    t.includes('退款') ||
    t.startsWith('+')
  ) {
    return 'income';
  }
  if (
    t === 'expense' ||
    t === 'debit' ||
    t.includes('支出') ||
    t === '支' ||
    t.includes('转出') ||
    t.includes('付款') ||
    t.startsWith('-')
  ) {
    return 'expense';
  }

  const amtTrim = rawAmount.replace(/[¥￥,\s]/g, '');
  if (amtTrim.startsWith('+')) return 'income';
  if (amtTrim.startsWith('-')) return 'expense';

  const context = `${catStr} ${merchStr} ${noteStr}`.toLowerCase();
  if (
    (context.includes('转入') && !context.includes('余额宝') && !context.includes('零钱通')) ||
    context.includes('收款') ||
    context.includes('收到') ||
    context.includes('收钱') ||
    context.includes('退款') ||
    context.includes('退回') ||
    context.includes('工资') ||
    context.includes('报销') ||
    context.includes('奖金') ||
    context.includes('分红') ||
    context.includes('利息') ||
    context.includes('income')
  ) {
    return 'income';
  }

  return 'expense';
}
