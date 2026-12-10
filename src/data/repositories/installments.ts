import type { SqlDb } from '../db/types';
import {
  installmentDate,
  splitInstallments,
  validateTransaction,
  ValidationError,
  type InstallmentRow,
} from '../../domain';
import type { Kurus } from '../../utils/money';
import { newId } from '../../utils/id';

export const MAX_INSTALLMENTS = 120;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface PlanInput {
  title: string;
  total: Kurus;
  count: number;
  /** İlk taksitin tarihi (YYYY-MM-DD). Sonraki taksitler birer ay ara ile oluşur. */
  firstDate: string;
  accountId: string;
  categoryId: string;
  note?: string;
}

export class InstallmentRepository {
  constructor(private readonly db: SqlDb) {}

  /** Taksit planı: count adet gider kaydı oluşturur. Hepsi tek transaction içinde yazılır. */
  async createPlan(input: PlanInput): Promise<string> {
    const title = input.title.trim();
    if (!title) throw new ValidationError('Taksit için bir açıklama girin.');
    if (!Number.isInteger(input.total) || input.total <= 0) {
      throw new ValidationError('Toplam tutar pozitif bir değer olmalıdır.');
    }
    if (!Number.isInteger(input.count) || input.count < 2 || input.count > MAX_INSTALLMENTS) {
      throw new ValidationError(`Taksit sayısı 2 ile ${MAX_INSTALLMENTS} arasında olmalıdır.`);
    }
    if (!DATE_RE.test(input.firstDate)) throw new ValidationError('Tarih GG.AA.YYYY biçiminde olmalıdır.');

    const accounts = await this.db.all<{ id: string }>('SELECT id FROM accounts WHERE id = ?', [input.accountId]);
    if (accounts.length === 0) throw new ValidationError('Hesap bulunamadı.');

    const categories = await this.db.all<{ kind: string }>(
      'SELECT kind FROM categories WHERE id = ?',
      [input.categoryId],
    );
    if (categories.length === 0) throw new ValidationError('Kategori seçin.');
    if (categories[0].kind !== 'expense') {
      throw new ValidationError('Taksit yalnızca gider kategorisine eklenebilir.');
    }

    const group = newId();
    const parts = splitInstallments(input.total, input.count);
    const note = input.note?.trim() || null;

    await this.db.transaction(async () => {
      for (let i = 0; i < input.count; i++) {
        const num = i + 1;
        const date = installmentDate(input.firstDate, i);
        const description = `${title} (${num}/${input.count})`;
        validateTransaction({
          id: group,
          type: 'expense',
          amount: parts[i],
          date,
          accountId: input.accountId,
          categoryId: input.categoryId,
          description,
        });
        await this.db.run(
          `INSERT INTO transactions (id, type, amount, date, account_id, to_account_id, category_id,
             description, note, recurrence, installment_group, installment_no, installment_count, installment_title)
           VALUES (?, 'expense', ?, ?, ?, NULL, ?, ?, ?, 'none', ?, ?, ?, ?)`,
          [newId(), parts[i], date, input.accountId, input.categoryId, description, note, group, num, input.count, title],
        );
      }
    });
    return group;
  }

  /** Tüm taksit kayıtları (plan özeti ve takvim için). */
  async listRows(): Promise<InstallmentRow[]> {
    const rows = await this.db.all<{
      g: string;
      num: number;
      cnt: number;
      title: string;
      account_id: string;
      amount: number;
      date: string;
    }>(
      `SELECT installment_group AS g, installment_no AS num, installment_count AS cnt,
              installment_title AS title, account_id, amount, date
         FROM transactions
        WHERE installment_group IS NOT NULL
        ORDER BY installment_group, installment_no`,
    );
    return rows.map((r) => ({
      group: r.g,
      num: r.num,
      count: r.cnt,
      title: r.title,
      accountId: r.account_id,
      amount: r.amount,
      date: r.date,
    }));
  }

  /** Planın tüm taksitlerini siler (geçmiş dahil). */
  async deletePlan(group: string): Promise<void> {
    const rows = await this.db.all<{ n: number }>(
      'SELECT COUNT(*) AS n FROM transactions WHERE installment_group = ?',
      [group],
    );
    if (rows[0].n === 0) throw new ValidationError('Taksit planı bulunamadı.');
    await this.db.run('DELETE FROM transactions WHERE installment_group = ?', [group]);
  }
}
