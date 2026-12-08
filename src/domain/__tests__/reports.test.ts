import { describe, it, expect } from 'vitest';
import { buildMonthReport, formatMonthTR, percentChange } from '../reports';
import type { Transaction } from '../types';

const names: Record<string, string> = { 'exp-market': 'Market', 'exp-restoran': 'Restoran' };
const nameOf = (k: string) => names[k] ?? k;

const txs: Transaction[] = [
  { id: '1', type: 'income', amount: 4000000, date: '2026-11-01', accountId: 'a' },
  { id: '2', type: 'expense', amount: 2000000, date: '2026-11-10', accountId: 'a', categoryId: 'exp-market' },
  { id: '3', type: 'income', amount: 5000000, date: '2026-12-01', accountId: 'a' },
  { id: '4', type: 'expense', amount: 600000, date: '2026-12-03', accountId: 'a', categoryId: 'exp-market' },
  { id: '5', type: 'expense', amount: 400000, date: '2026-12-08', accountId: 'a', categoryId: 'exp-restoran' },
  { id: '6', type: 'transfer', amount: 100000, date: '2026-12-09', accountId: 'a', toAccountId: 'b' },
];

describe('formatMonthTR', () => {
  it('ayı Türkçe tam adıyla gösterir', () => {
    expect(formatMonthTR('2026-12')).toBe('Aralık 2026');
    expect(formatMonthTR('2026-01')).toBe('Ocak 2026');
  });
});

describe('percentChange', () => {
  it('artış ve azalışı yüzde olarak verir', () => {
    expect(percentChange(120, 100)).toBe(20);
    expect(percentChange(50, 100)).toBe(-50);
  });

  it('önceki değer sıfırsa null döner', () => {
    expect(percentChange(100, 0)).toBeNull();
  });
});

describe('buildMonthReport', () => {
  const report = buildMonthReport(txs, '2026-12', nameOf);

  it('seçilen ayın gelir, gider ve tasarrufunu verir', () => {
    expect(report.current.income).toBe(5000000);
    expect(report.current.expense).toBe(1000000);
    expect(report.current.savings).toBe(4000000);
    expect(report.current.savingsRate).toBe(80);
  });

  it('önceki ayla yüzdelik karşılaştırma yapar', () => {
    expect(report.previous.income).toBe(4000000);
    expect(report.incomeChange).toBe(25);
    expect(report.expenseChange).toBe(-50);
  });

  it('kategori dağılımını büyükten küçüğe ve tam olarak verir', () => {
    expect(report.categories.map((c) => c.name)).toEqual(['Market', 'Restoran']);
    expect(report.categories[0].amount).toBe(600000);
    expect(report.categories[0].percent).toBeCloseTo(60);
    expect(report.categories.reduce((s, c) => s + c.amount, 0)).toBe(report.current.expense);
  });

  it('işlem sayısını seçilen ay için sayar (transferler dahil)', () => {
    expect(report.transactionCount).toBe(4);
  });

  it('önceki ay verisi yoksa değişim null olur', () => {
    // 2026-05 hiç kayıt içermiyor, bu yüzden 2026-06 için karşılaştırma yapılamaz.
    const r = buildMonthReport(txs, '2026-06', nameOf);
    expect(r.incomeChange).toBeNull();
    expect(r.expenseChange).toBeNull();
    expect(r.current.income).toBe(0);
  });
});
