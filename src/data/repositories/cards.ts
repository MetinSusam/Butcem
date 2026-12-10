import type { SqlDb } from '../db/types';
import { ValidationError, type CardSettings } from '../../domain';

export interface CardRecord extends CardSettings {
  accountId: string;
  bankName: string;
}

interface CardRow {
  account_id: string;
  bank_name: string;
  card_limit: number;
  statement_day: number;
  due_day: number;
}

function toCard(r: CardRow): CardRecord {
  return {
    accountId: r.account_id,
    bankName: r.bank_name,
    limit: r.card_limit,
    statementDay: r.statement_day,
    dueDay: r.due_day,
  };
}

function assertCard(c: CardRecord): void {
  if (!Number.isInteger(c.limit) || c.limit < 0) {
    throw new ValidationError('Kart limiti sıfır veya pozitif bir tutar olmalıdır.');
  }
  if (!Number.isInteger(c.statementDay) || c.statementDay < 1 || c.statementDay > 31) {
    throw new ValidationError('Hesap kesim günü 1 ile 31 arasında olmalıdır.');
  }
  if (!Number.isInteger(c.dueDay) || c.dueDay < 1 || c.dueDay > 31) {
    throw new ValidationError('Son ödeme günü 1 ile 31 arasında olmalıdır.');
  }
}

export class CreditCardRepository {
  constructor(private readonly db: SqlDb) {}

  async list(): Promise<CardRecord[]> {
    const rows = await this.db.all<CardRow>(
      'SELECT account_id, bank_name, card_limit, statement_day, due_day FROM credit_cards ORDER BY bank_name',
    );
    return rows.map(toCard);
  }

  async get(accountId: string): Promise<CardRecord | null> {
    const rows = await this.db.all<CardRow>(
      'SELECT account_id, bank_name, card_limit, statement_day, due_day FROM credit_cards WHERE account_id = ?',
      [accountId],
    );
    return rows.length > 0 ? toCard(rows[0]) : null;
  }

  /** Kart bilgisini ekler veya günceller. Yalnızca kredi kartı türündeki hesaplara yazılır. */
  async save(card: CardRecord): Promise<void> {
    assertCard(card);
    const accounts = await this.db.all<{ type: string }>('SELECT type FROM accounts WHERE id = ?', [card.accountId]);
    if (accounts.length === 0) throw new ValidationError('Hesap bulunamadı.');
    if (accounts[0].type !== 'credit_card') {
      throw new ValidationError('Kart bilgileri yalnızca kredi kartı hesabına eklenebilir.');
    }
    await this.db.run(
      `INSERT INTO credit_cards (account_id, bank_name, card_limit, statement_day, due_day)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(account_id) DO UPDATE SET
         bank_name = excluded.bank_name,
         card_limit = excluded.card_limit,
         statement_day = excluded.statement_day,
         due_day = excluded.due_day`,
      [card.accountId, card.bankName.trim(), card.limit, card.statementDay, card.dueDay],
    );
  }
}
