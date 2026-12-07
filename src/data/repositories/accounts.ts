import type { SqlDb } from '../db/types';
import { accountBalance, ValidationError, type Account } from '../../domain';
import type { Kurus } from '../../utils/money';
import { newId } from '../../utils/id';
import { loadTransactions } from './transactions';

export const ACCOUNT_TYPES = ['cash', 'bank', 'savings', 'fx', 'investment', 'credit_card'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export interface AccountRecord extends Account {
  type: AccountType;
}

export type NewAccount = Omit<AccountRecord, 'id'>;

interface AccountRow {
  id: string;
  name: string;
  type: AccountType;
  opening_balance: number;
}

function toAccount(r: AccountRow): AccountRecord {
  return { id: r.id, name: r.name, type: r.type, openingBalance: r.opening_balance };
}

function assertAccount(a: AccountRecord): void {
  if (!a.name) throw new ValidationError('Hesap adı boş olamaz.');
  if (!ACCOUNT_TYPES.includes(a.type)) throw new ValidationError('Geçersiz hesap türü.');
  if (!Number.isInteger(a.openingBalance)) throw new ValidationError('Açılış bakiyesi kuruş tam sayısı olmalıdır.');
}

export class AccountRepository {
  constructor(private readonly db: SqlDb) {}

  async list(): Promise<AccountRecord[]> {
    const rows = await this.db.all<AccountRow>(
      'SELECT id, name, type, opening_balance FROM accounts ORDER BY name',
    );
    return rows.map(toAccount);
  }

  async get(id: string): Promise<AccountRecord> {
    const rows = await this.db.all<AccountRow>(
      'SELECT id, name, type, opening_balance FROM accounts WHERE id = ?',
      [id],
    );
    if (rows.length === 0) throw new ValidationError('Hesap bulunamadı.');
    return toAccount(rows[0]);
  }

  /** Her hesabın bakiyesini işlem kayıtlarından hesaplar (tek kaynak: domain). */
  async listWithBalances(): Promise<Array<AccountRecord & { balance: Kurus }>> {
    const accounts = await this.list();
    const transactions = await loadTransactions(this.db);
    return accounts.map((a) => ({ ...a, balance: accountBalance(a, transactions) }));
  }

  async create(input: NewAccount): Promise<AccountRecord> {
    const account: AccountRecord = { ...input, name: input.name.trim(), id: newId() };
    assertAccount(account);
    await this.db.run(
      'INSERT INTO accounts (id, name, type, opening_balance) VALUES (?, ?, ?, ?)',
      [account.id, account.name, account.type, account.openingBalance],
    );
    return account;
  }

  async update(id: string, patch: Partial<NewAccount>): Promise<AccountRecord> {
    const current = await this.get(id);
    const next: AccountRecord = {
      id,
      name: patch.name?.trim() ?? current.name,
      type: patch.type ?? current.type,
      openingBalance: patch.openingBalance ?? current.openingBalance,
    };
    assertAccount(next);
    await this.db.run(
      'UPDATE accounts SET name = ?, type = ?, opening_balance = ? WHERE id = ?',
      [next.name, next.type, next.openingBalance, id],
    );
    return next;
  }

  /** Hareketi olan hesap silinmez; önce hareketler silinmeli veya taşınmalı. */
  async delete(id: string): Promise<void> {
    const rows = await this.db.all<{ n: number }>(
      'SELECT COUNT(*) AS n FROM transactions WHERE account_id = ? OR to_account_id = ?',
      [id, id],
    );
    if (rows[0].n > 0) {
      throw new ValidationError('Hareketi olan hesap silinemez. Önce bu hesabın işlemlerini silin.');
    }
    await this.db.run('DELETE FROM accounts WHERE id = ?', [id]);
  }
}
