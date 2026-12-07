import { describe, it, expect } from 'vitest';
import { expenseSlices, monthlyTrend, shiftYearMonth } from '../charts';
import type { Transaction } from '../types';

describe('expenseSlices', () => {
  const names: Record<string, string> = { a: 'Market', b: 'Restoran', c: 'Ulaşım', d: 'Giyim', e: 'Sağlık', f: 'Eğitim' };
  const nameOf = (k: string) => names[k] ?? k;

  it('kategorileri büyükten küçüğe sıralar ve yüzdeleri hesaplar', () => {
    const slices = expenseSlices({ a: 6000, b: 4000 }, nameOf);
    expect(slices.map((s) => s.name)).toEqual(['Market', 'Restoran']);
    expect(slices[0].percent).toBe(60);
    expect(slices[1].percent).toBe(40);
  });

  it('en büyük 5 dışındakileri tek "Diğer" diliminde toplar', () => {
    const slices = expenseSlices({ a: 600, b: 500, c: 400, d: 300, e: 200, f: 100 }, nameOf, 5);
    expect(slices.length).toBe(6);
    expect(slices[5]).toMatchObject({ name: 'Diğer', amount: 100 });
    const sum = slices.reduce((s, x) => s + x.amount, 0);
    expect(sum).toBe(2100);
  });

  it('gider yoksa boş liste döner', () => {
    expect(expenseSlices({}, nameOf)).toEqual([]);
    expect(expenseSlices({ a: 0 }, nameOf)).toEqual([]);
  });
});

describe('shiftYearMonth', () => {
  it('yıl sınırını doğru aşar', () => {
    expect(shiftYearMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftYearMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftYearMonth('2026-12', -5)).toBe('2026-07');
    expect(shiftYearMonth('2026-12', 0)).toBe('2026-12');
  });
});

describe('monthlyTrend', () => {
  const txs: Transaction[] = [
    { id: '1', type: 'income', amount: 5000000, date: '2026-10-01', accountId: 'a' },
    { id: '2', type: 'expense', amount: 200000, date: '2026-11-15', accountId: 'a', categoryId: 'exp-market' },
    { id: '3', type: 'expense', amount: 300000, date: '2026-12-02', accountId: 'a', categoryId: 'exp-market' },
    { id: '4', type: 'transfer', amount: 100000, date: '2026-12-03', accountId: 'a', toAccountId: 'b' },
  ];

  it('bitiş ayını dahil ederek eskiden yeniye sıralı seri üretir', () => {
    const trend = monthlyTrend(txs, '2026-12', 3);
    expect(trend.map((p) => p.yearMonth)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(trend.map((p) => p.label)).toEqual(['Eki', 'Kas', 'Ara']);
  });

  it('her ay için gelir ve gideri doğru toplar, transferi dışlar', () => {
    const trend = monthlyTrend(txs, '2026-12', 3);
    expect(trend[0]).toMatchObject({ income: 5000000, expense: 0 });
    expect(trend[1]).toMatchObject({ income: 0, expense: 200000 });
    expect(trend[2]).toMatchObject({ income: 0, expense: 300000 });
  });

  it('varsayılan 6 ay döner', () => {
    expect(monthlyTrend([], '2026-12')).toHaveLength(6);
  });
});
