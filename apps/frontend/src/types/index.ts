// User types
export interface User {
    id: string;
    email: string;
    first_name?: string;
    last_name?: string;
    bio?: string;
    avatar_url?: string;
}

export interface AuthResponse {
    token: string;
    user: User;
}

export interface LoginRequest {
    email: string;
    password: string;
}

export interface RegisterRequest {
    email: string;
    password: string;
}

export interface UpdateProfileRequest {
    first_name?: string;
    last_name?: string;
    bio?: string;
}

// Folder types
export interface Folder {
    id: string;
    name: string;
    description?: string;
    icon?: string;
    color?: string;
    note_count: number;
    created_at: string;
    updated_at: string;
}

/** Folder as embedded inside a note (no counters / timestamps). */
export type FolderSummary = Pick<Folder, 'id' | 'name' | 'description' | 'icon' | 'color'>;

export interface CreateFolderRequest {
    name: string;
    description?: string;
    icon?: string;
    color?: string;
}

// Tag types
export interface Tag {
    id: string;
    name: string;
    color?: string;
    created_at: string;
}

export interface CreateTagRequest {
    name: string;
    color?: string;
}

// Note types
export interface NoteImage {
    id: string;
    image_url: string;
    created_at: string;
}

export interface Note {
    id: string;
    title: string;
    content?: string;
    is_pinned: boolean;
    folder_id?: string;
    folder?: FolderSummary;
    tags: Tag[];
    images: NoteImage[];
    created_at: string;
    updated_at: string;
}

export interface CreateNoteRequest {
    title: string;
    content?: string;
    folder_id?: string;
    is_pinned?: boolean;
    tag_ids?: string[];
}

export interface UpdateNoteRequest {
    title?: string;
    content?: string;
    folder_id?: string;
    is_pinned?: boolean;
    tag_ids?: string[];
}

export interface NotesListResponse {
    notes: Note[];
    total: number;
    page: number;
    page_size: number;
    total_pages: number;
}

export interface NoteQueryParams {
    page?: number;
    page_size?: number;
    search?: string;
    folder_id?: string;
    tag_id?: string;
    is_pinned?: boolean;
}

// Ledger / Accounting types
export type TransactionType = 'expense' | 'income';

export interface LedgerAccount {
    id: string;
    name: string;
    account_type: string;
    balance_cents: number;
    icon?: string;
    color?: string;
    created_at: string;
    updated_at: string;
}

export interface LedgerCategory {
    id: string;
    name: string;
    tx_type: TransactionType;
    icon?: string;
    color?: string;
    is_default: boolean;
}

export interface LedgerTransaction {
    id: string;
    account_id: string;
    account_name?: string;
    category_id?: string;
    category_name?: string;
    category_icon?: string;
    category_color?: string;
    tx_type: TransactionType;
    amount_cents: number;
    merchant?: string;
    note?: string;
    occurred_at: string;
    created_at: string;
    updated_at: string;
}

export interface CreateTransactionInput {
    account_id: string;
    category_id?: string;
    tx_type: TransactionType;
    amount_cents: number;
    merchant?: string;
    note?: string;
    occurred_at?: string;
}

export interface CategoryBreakdown {
    category_id: string;
    category_name: string;
    category_color?: string;
    total_cents: number;
    tx_count: number;
    percentage: number;
}

export interface MonthlySummary {
    month: string; // YYYY-MM
    total_income_cents: number;
    total_expense_cents: number;
    net_cents: number;
    tx_count: number;
    by_category: CategoryBreakdown[];
}

export type TrendGranularity = 'week' | 'month' | 'year';

export interface TrendPoint {
    label: string;
    income_cents: number;
    expense_cents: number;
}
