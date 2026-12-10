import type { Kurus } from '../utils/money';
import { budgetLevel, type BudgetLevel } from './budget';

export interface BudgetLine {
  categoryId: string;
  name: string;
  limit: Kurus;
}

export interface BudgetRow extends BudgetLine {
  spent: Kurus;
  /** Limit - harcama. Negatifse limit aşılmıştır. */
  remaining: Kurus;
  percent: number;
  level: BudgetLevel;
}

export interface BudgetOverview {
  limit: Kurus;
  spent: Kurus;
  percent: number;
  level: BudgetLevel;
}

/** Her kategori için harcama, kalan tutar ve uyarı seviyesi. En yüksek oranlı kategori üstte. */
export function budgetRows(lines: BudgetLine[], spentByCategory: Record<string, Kurus>): BudgetRow[] {
  return lines
    .map((line) => {
      const spent = spentByCategory[line.categoryId] ?? 0;
      return {
        ...line,
        spent,
        remaining: line.limit - spent,
        percent: line.limit > 0 ? (spent / line.limit) * 100 : 0,
        level: budgetLevel(spent, line.limit),
      };
    })
    .sort((a, b) => b.percent - a.percent || a.name.localeCompare(b.name, 'tr'));
}

/** Tüm bütçelerin toplamı: toplam limit, toplam harcama ve genel kullanım oranı. */
export function budgetOverview(lines: BudgetLine[], spentByCategory: Record<string, Kurus>): BudgetOverview {
  const limit = lines.reduce((s, l) => s + l.limit, 0);
  const spent = lines.reduce((s, l) => s + (spentByCategory[l.categoryId] ?? 0), 0);
  return {
    limit,
    spent,
    percent: limit > 0 ? (spent / limit) * 100 : 0,
    level: limit > 0 ? budgetLevel(spent, limit) : 'ok',
  };
}
