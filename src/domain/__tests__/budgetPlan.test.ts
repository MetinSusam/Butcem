import { describe, it, expect } from 'vitest';
import { budgetOverview, budgetRows, type BudgetLine } from '../budgetPlan';

const lines: BudgetLine[] = [
  { categoryId: 'exp-market', name: 'Market', limit: 1500000 },
  { categoryId: 'exp-ulasim', name: 'Ulaşım', limit: 500000 },
];
const spent = { 'exp-market': 1125000, 'exp-ulasim': 600000 };

describe('budgetRows', () => {
  it('harcama, kalan ve seviyeyi hesaplar, en yüksek oranı üste koyar', () => {
    const rows = budgetRows(lines, spent);
    expect(rows.map((r) => r.name)).toEqual(['Ulaşım', 'Market']);
    expect(rows[0]).toMatchObject({ percent: 120, remaining: -100000, level: 'exceeded' });
    expect(rows[1]).toMatchObject({ percent: 75, remaining: 375000, level: 'warn75' });
  });

  it('hiç harcama yoksa harcama sıfır ve seviye ok olur', () => {
    const [row] = budgetRows([lines[0]], {});
    expect(row).toMatchObject({ spent: 0, remaining: 1500000, level: 'ok' });
  });
});

describe('budgetOverview', () => {
  it('toplam limit, harcama ve oranı verir', () => {
    expect(budgetOverview(lines, spent)).toEqual({
      limit: 2000000,
      spent: 1725000,
      percent: 86.25,
      level: 'warn75',
    });
  });

  it('bütçe yoksa genel durum ok olur', () => {
    expect(budgetOverview([], spent)).toEqual({ limit: 0, spent: 0, percent: 0, level: 'ok' });
  });
});
