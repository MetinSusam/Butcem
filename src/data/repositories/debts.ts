import type { SqlDb } from '../db/types';
import {
  ValidationError,
  validatePayment,
  type Debt,
  type DebtDirection,
  type DebtPayment,
} from '../../domain';
import type { Kurus } from '../../utils/money';
import { newId } from '../../utils/id';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const DEBT_DIRECTIONS: DebtDirection[] = ['payable', 'receivable'];

export interface DebtInput {
  direction: DebtDirection;
  person: string;
  principal: Kurus;
  dueDate?: string;
  note?: string;
}

export interface PaymentInput {
  accountId: string;
  amount: Kurus;
  date: string;
}

interface DebtRow {
  id: string;
  direction: DebtDirection;
  person: string;
  principal: number;
  due_date: string | null;
  note: string | null;
}

const DEBT_COLUMNS = 'id, direction, person, principal, due_date, note';

function toDebt(r: DebtRow): Debt {
  return {
    id: r.id,
    direction: r.direction,
    person: r.person,
    principal: r.principal,
    dueDate: r.due_date ?? undefined,
    note: r.note ?? undefined,
  };
}

/** Tüm borç ödemelerini, yönlerini borç kaydından alarak yükler. Bakiye hesabında da kullanılır. */
export async function loadDebtPayments(db: SqlDb): Promise<DebtPayment[]> {
  const rows = await db.all<{
    id: string;
    debt_id: string;
    direction: DebtDirection;
    account_id: string;
    amount: number;
    date: string;
  }>(
    `SELECT p.id, p.debt_id, d.direction, p.account_id, p.amount, p.date
       FROM debt_payments p JOIN debts d ON d.id = p.debt_id
      ORDER BY p.date, p.id`,
  );
  return rows.map((r) => ({
    id: r.id,
    debtId: r.debt_id,
    direction: r.direction,
    accountId: r.account_id,
    amount: r.amount,
    date: r.date,
  }));
}

function normalize(input: DebtInput): Omit<Debt, 'id'> {
  return {
    direction: input.direction,
    person: input.person.trim(),
    principal: input.principal,
    dueDate: input.dueDate || undefined,
    note: input.note?.trim() || undefined,
  };
}

function assertDebt(d: Debt): void {
  if (!DEBT_DIRECTIONS.includes(d.direction)) throw new ValidationError('Borç türü geçersiz.');
  if (!d.person) throw new ValidationError('Kişi adı boş olamaz.');
  if (!Number.isInteger(d.principal) || d.principal <= 0) {
    throw new ValidationError('Tutar pozitif bir tam sayı (kuruş) olmalıdır.');
  }
  if (d.dueDate !== undefined && !DATE_RE.test(d.dueDate)) {
    throw new ValidationError('Vade tarihi YYYY-MM-DD biçiminde olmalıdır.');
  }
}

export class DebtRepository {
  constructor(private readonly db: SqlDb) {}

  async list(): Promise<Debt[]> {
    const rows = await this.db.all<DebtRow>(`SELECT ${DEBT_COLUMNS} FROM debts ORDER BY person, created_at`);
    return rows.map(toDebt);
  }

  async get(id: string): Promise<Debt> {
    const rows = await this.db.all<DebtRow>(`SELECT ${DEBT_COLUMNS} FROM debts WHERE id = ?`, [id]);
    if (rows.length === 0) throw new ValidationError('Borç kaydı bulunamadı.');
    return toDebt(rows[0]);
  }

  listPayments(): Promise<DebtPayment[]> {
    return loadDebtPayments(this.db);
  }

  async create(input: DebtInput): Promise<Debt> {
    const debt: Debt = { id: newId(), ...normalize(input) };
    assertDebt(debt);
    await this.db.run(`INSERT INTO debts (${DEBT_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?)`, [
      debt.id,
      debt.direction,
      debt.person,
      debt.principal,
      debt.dueDate ?? null,
      debt.note ?? null,
    ]);
    return debt;
  }

  async update(id: string, input: DebtInput): Promise<Debt> {
    const current = await this.get(id);
    const next: Debt = { id, ...normalize(input) };
    assertDebt(next);

    const rows = await this.db.all<{ paid: number }>(
      'SELECT COALESCE(SUM(amount), 0) AS paid FROM debt_payments WHERE debt_id = ?',
      [id],
    );
    const paid = rows[0].paid;
    if (paid > 0 && next.direction !== current.direction) {
      throw new ValidationError('Ödemesi olan borcun türü değiştirilemez.');
    }
    if (next.principal < paid) {
      throw new ValidationError('Anapara, şimdiye kadar ödenen tutardan küçük olamaz.');
    }

    await this.db.run(
      'UPDATE debts SET direction = ?, person = ?, principal = ?, due_date = ?, note = ? WHERE id = ?',
      [next.direction, next.person, next.principal, next.dueDate ?? null, next.note ?? null, id],
    );
    return next;
  }

  /** Ödeme (payable) ya da tahsilat (receivable) ekler. Kalan borcu aşamaz. */
  async addPayment(debtId: string, input: PaymentInput): Promise<DebtPayment> {
    const debt = await this.get(debtId);

    const accounts = await this.db.all<{ id: string }>('SELECT id FROM accounts WHERE id = ?', [input.accountId]);
    if (accounts.length === 0) throw new ValidationError('Hesap bulunamadı.');
    if (!Number.isInteger(input.amount) || input.amount <= 0) {
      throw new ValidationError('Tutar pozitif bir tam sayı (kuruş) olmalıdır.');
    }
    if (!DATE_RE.test(input.date)) throw new ValidationError('Tarih YYYY-MM-DD biçiminde olmalıdır.');

    const payments = await loadDebtPayments(this.db);
    validatePayment(debt, payments, input.amount);

    const payment: DebtPayment = {
      id: newId(),
      debtId,
      direction: debt.direction,
      accountId: input.accountId,
      amount: input.amount,
      date: input.date,
    };
    await this.db.run(
      'INSERT INTO debt_payments (id, debt_id, account_id, amount, date) VALUES (?, ?, ?, ?, ?)',
      [payment.id, debtId, input.accountId, input.amount, input.date],
    );
    return payment;
  }

  async deletePayment(id: string): Promise<void> {
    await this.db.run('DELETE FROM debt_payments WHERE id = ?', [id]);
  }

  /** Ödemesi olan borç silinmez; önce ödemeler silinmeli. */
  async delete(id: string): Promise<void> {
    await this.get(id);
    const rows = await this.db.all<{ n: number }>('SELECT COUNT(*) AS n FROM debt_payments WHERE debt_id = ?', [id]);
    if (rows[0].n > 0) {
      throw new ValidationError('Ödemesi olan borç silinemez. Önce ödemeleri silin.');
    }
    await this.db.run('DELETE FROM debts WHERE id = ?', [id]);
  }
}

