import type { SqlDb, SqlValue } from '../db/types';
import {
  validateTransaction,
  ValidationError,
  type Transaction,
  type TransactionType,
} from '../../domain';
import { newId } from '../../utils/id';

export type Recurrence = 'none' | 'weekly' | 'monthly' | 'yearly';

export interface TransactionRecord extends Transaction {
  note?: string;
  recurrence: Recurrence;
}

export type NewTransaction = Omit<TransactionRecord, 'id' | 'recurrence'> & { recurrence?: Recurrence };

export interface TransactionFilter {
  from?: string;
  to?: string;
  type?: TransactionType;
  accountId?: string;
  categoryId?: string;
}

interface TxRow {
  id: string;
  type: TransactionType;
  amount: number;
  date: string;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  description: string | null;
  note: string | null;
  recurrence: Recurrence;
}

const SELECT_COLUMNS =
  'id, type, amount, date, account_id, to_account_id, category_id, description, note, recurrence';

function toRecord(r: TxRow): TransactionRecord {
  return {
    id: r.id,
    type: r.type,
    amount: r.amount,
    date: r.date,
    accountId: r.account_id,
    toAccountId: r.to_account_id ?? undefined,
    categoryId: r.category_id ?? undefined,
    description: r.description ?? undefined,
    note: r.note ?? undefined,
    recurrence: r.recurrence,
  };
}

/** Tüm işlemleri (isteğe bağlı filtreyle) yükler. Bakiye hesabı için de kullanılır. */
export async function loadTransactions(db: SqlDb, filter: TransactionFilter = {}): Promise<TransactionRecord[]> {
  const clauses: string[] = [];
  const params: SqlValue[] = [];

  if (filter.from) {
    clauses.push('date >= ?');
    params.push(filter.from);
  }
  if (filter.to) {
    clauses.push('date <= ?');
    params.push(filter.to);
  }
  if (filter.type) {
    clauses.push('type = ?');
    params.push(filter.type);
  }
  if (filter.accountId) {
    clauses.push('(account_id = ? OR to_account_id = ?)');
    params.push(filter.accountId, filter.accountId);
  }
  if (filter.categoryId) {
    clauses.push('category_id = ?');
    params.push(filter.categoryId);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await db.all<TxRow>(
    `SELECT ${SELECT_COLUMNS} FROM transactions ${where} ORDER BY date, id`,
    params,
  );
  return rows.map(toRecord);
}

export class TransactionRepository {
  constructor(private readonly db: SqlDb) {}

  list(filter?: TransactionFilter): Promise<TransactionRecord[]> {
    return loadTransactions(this.db, filter);
  }

  async get(id: string): Promise<TransactionRecord> {
    const rows = await this.db.all<TxRow>(`SELECT ${SELECT_COLUMNS} FROM transactions WHERE id = ?`, [id]);
    if (rows.length === 0) throw new ValidationError('İşlem bulunamadı.');
    return toRecord(rows[0]);
  }

  async create(input: NewTransaction): Promise<TransactionRecord> {
    const record: TransactionRecord = { recurrence: 'none', ...input, id: newId() };
    await this.assertConsistent(record);
    await this.db.run(
      `INSERT INTO transactions (${SELECT_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      toParams(record),
    );
    return record;
  }

  async update(id: string, patch: Partial<NewTransaction>): Promise<TransactionRecord> {
    await this.assertNotInstallment(id);
    const current = await this.get(id);
    const next: TransactionRecord = { ...current, ...patch, id };
    await this.assertConsistent(next);
    await this.db.run(
      `UPDATE transactions SET type = ?, amount = ?, date = ?, account_id = ?, to_account_id = ?,
         category_id = ?, description = ?, note = ?, recurrence = ? WHERE id = ?`,
      [...toParams(next).slice(1), id],
    );
    return next;
  }

  async delete(id: string): Promise<void> {
    await this.assertNotInstallment(id);
    await this.db.run('DELETE FROM transactions WHERE id = ?', [id]);
  }

  private async assertNotInstallment(id: string): Promise<void> {
    const rows = await this.db.all<{ g: string | null }>(
      'SELECT installment_group AS g FROM transactions WHERE id = ?',
      [id],
    );
    if (rows.length > 0 && rows[0].g) {
      throw new ValidationError(
        'Taksitli işlem tek tek değiştirilemez veya silinemez. Taksit planını Hesaplar > Taksitler bölümünden silin.',
      );
    }
  }

  private async assertConsistent(t: TransactionRecord): Promise<void> {
    validateTransaction(t);

    const accountIds = [t.accountId, t.toAccountId].filter((x): x is string => Boolean(x));
    for (const accountId of accountIds) {
      const rows = await this.db.all<{ id: string }>('SELECT id FROM accounts WHERE id = ?', [accountId]);
      if (rows.length === 0) throw new ValidationError('Hesap bulunamadı.');
    }

    if (t.type === 'transfer') {
      if (t.categoryId) throw new ValidationError('Transfer işlemine kategori atanamaz.');
      return;
    }

    if (t.categoryId) {
      const rows = await this.db.all<{ kind: string }>('SELECT kind FROM categories WHERE id = ?', [t.categoryId]);
      if (rows.length === 0) throw new ValidationError('Kategori bulunamadı.');
      if (rows[0].kind !== t.type) throw new ValidationError('Kategori işlem türüyle uyumlu değil.');
    }
  }
}

function toParams(t: TransactionRecord): SqlValue[] {
  return [
    t.id,
    t.type,
    t.amount,
    t.date,
    t.accountId,
    t.toAccountId ?? null,
    t.categoryId ?? null,
    t.description ?? null,
    t.note ?? null,
    t.recurrence,
  ];
}
