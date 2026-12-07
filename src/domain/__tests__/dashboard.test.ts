import { describe, it, expect } from 'vitest';
import { buildDashboard } from '../dashboard';
import type { Transaction } from '../types';

const txs: Transaction[] = [
  { id: '1', type: 'income', amount: 5000000, date: '2026-12-01', accountId: 'a' },
  { id: '2', type: 'expense', amount: 1000000, date: '2026-12-03', accountId: 'a', categoryId: 'exp-market' },
  { id: '3', type: 'expense', amount: 500000, date: '2026-11-20', accountId: 'a', categoryId: 'exp-market' },
  { id: '4', type: 'transfer', amount: 200000, date: '2026-12-04', accountId: 'a', toAccountId: 'b' },
];

describe('buildDashboard', () => {
  it('varlık, borç ve net varlığı hesaplar', () => {
    const summary = buildDashboard([6000000, -100000, 0], [], '2026-12');
    expect(summary.totalAssets).toBe(6000000);
    expect(summary.totalDebts).toBe(100000);
    expect(summary.netWorth).toBe(5900000);
  });

  it('aylık gelir, gider ve tasarrufu seçilen aya göre hesaplar', () => {
    const summary = buildDashboard([], txs, '2026-12');
    expect(summary.monthlyIncome).toBe(5000000);
    expect(summary.monthlyExpense).toBe(1000000);
    expect(summary.monthlySavings).toBe(4000000);
    expect(summary.savingsRate).toBe(80);
  });

  it('transferleri gelir/gider olarak saymaz', () => {
    const summary = buildDashboard([], txs, '2026-12');
    expect(summary.monthlyExpense).toBe(1000000);
  });

  it('gelir yoksa tasarruf oranı 0 döner', () => {
    const summary = buildDashboard([], [], '2026-12');
    expect(summary.savingsRate).toBe(0);
  });

  it('kategori giderlerini seçilen ay için verir', () => {
    const summary = buildDashboard([], txs, '2026-12');
    expect(summary.expenseByCategory).toEqual({ 'exp-market': 1000000 });
  });
});
