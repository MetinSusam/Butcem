import type { SqlDb } from '../db/types';
import { ValidationError, type BudgetLine } from '../../domain';
import type { Kurus } from '../../utils/money';
import { newId } from '../../utils/id';

const YM_RE = /^\d{4}-\d{2}$/;

function assertYearMonth(ym: string): void {
  if (!YM_RE.test(ym)) throw new ValidationError('Ay YYYY-AA biçiminde olmalıdır.');
}

export class BudgetRepository {
  constructor(private readonly db: SqlDb) {}

  async listForMonth(yearMonth: string): Promise<BudgetLine[]> {
    assertYearMonth(yearMonth);
    const rows = await this.db.all<{ category_id: string; name: string; amount_limit: number }>(
      `SELECT b.category_id, c.name, b.amount_limit
         FROM budgets b JOIN categories c ON c.id = b.category_id
        WHERE b.year_month = ?
        ORDER BY c.name`,
      [yearMonth],
    );
    return rows.map((r) => ({ categoryId: r.category_id, name: r.name, limit: r.amount_limit }));
  }

  /** Ayın bütçesini ekler ya da günceller. Yalnızca gider kategorilerine tanımlanır. */
  async set(yearMonth: string, categoryId: string, limit: Kurus): Promise<void> {
    assertYearMonth(yearMonth);
    if (!Number.isInteger(limit) || limit <= 0) {
      throw new ValidationError('Bütçe tutarı sıfırdan büyük olmalıdır.');
    }
    const categories = await this.db.all<{ kind: string }>('SELECT kind FROM categories WHERE id = ?', [categoryId]);
    if (categories.length === 0) throw new ValidationError('Kategori bulunamadı.');
    if (categories[0].kind !== 'expense') {
      throw new ValidationError('Bütçe yalnızca gider kategorilerine tanımlanabilir.');
    }
    await this.db.run(
      `INSERT INTO budgets (id, year_month, category_id, amount_limit) VALUES (?, ?, ?, ?)
       ON CONFLICT(year_month, category_id) DO UPDATE SET amount_limit = excluded.amount_limit`,
      [newId(), yearMonth, categoryId, limit],
    );
  }

  async remove(yearMonth: string, categoryId: string): Promise<void> {
    assertYearMonth(yearMonth);
    await this.db.run('DELETE FROM budgets WHERE year_month = ? AND category_id = ?', [yearMonth, categoryId]);
  }

  /** Önceki ayın bütçelerini hedef aya kopyalar; hedefte zaten olanlar değişmez. Eklenen sayıyı döner. */
  async copyFrom(fromYearMonth: string, toYearMonth: string): Promise<number> {
    assertYearMonth(fromYearMonth);
    assertYearMonth(toYearMonth);
    const before = await this.countFor(toYearMonth);
    await this.db.run(
      `INSERT OR IGNORE INTO budgets (id, year_month, category_id, amount_limit)
       SELECT lower(hex(randomblob(16))), ?, category_id, amount_limit FROM budgets WHERE year_month = ?`,
      [toYearMonth, fromYearMonth],
    );
    return (await this.countFor(toYearMonth)) - before;
  }

  private async countFor(yearMonth: string): Promise<number> {
    const rows = await this.db.all<{ n: number }>('SELECT COUNT(*) AS n FROM budgets WHERE year_month = ?', [yearMonth]);
    return rows[0].n;
  }
}
