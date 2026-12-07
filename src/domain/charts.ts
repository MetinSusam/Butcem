import type { Kurus } from '../utils/money';
import { monthlySummary } from './transactions';
import type { Transaction } from './types';

export const MONTH_LABELS_TR = [
  'Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz',
  'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara',
] as const;

export interface CategorySlice {
  key: string;
  name: string;
  amount: Kurus;
  percent: number;
}

/**
 * Kategori giderlerini büyükten küçüğe sıralar. En büyük `maxSlices` kategoriyi
 * ayrı tutar; kalanları tek "Diğer" diliminde toplar.
 */
export function expenseSlices(
  byCategory: Record<string, Kurus>,
  nameOf: (key: string) => string,
  maxSlices = 5,
): CategorySlice[] {
  const entries = Object.entries(byCategory)
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, amount]) => sum + amount, 0);
  if (total === 0) return [];

  const head = entries.slice(0, maxSlices);
  const rest = entries.slice(maxSlices).reduce((sum, [, amount]) => sum + amount, 0);

  const slices: CategorySlice[] = head.map(([key, amount]) => ({
    key,
    name: nameOf(key),
    amount,
    percent: (amount / total) * 100,
  }));
  if (rest > 0) {
    slices.push({ key: '__diger', name: 'Diğer', amount: rest, percent: (rest / total) * 100 });
  }
  return slices;
}

/** "YYYY-MM" ayına `delta` ay ekler veya çıkarır. */
export function shiftYearMonth(yearMonth: string, delta: number): string {
  const [year, month] = yearMonth.split('-').map(Number);
  const index = year * 12 + (month - 1) + delta;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return `${y}-${String(m).padStart(2, '0')}`;
}

export interface MonthPoint {
  yearMonth: string;
  label: string;
  income: Kurus;
  expense: Kurus;
}

/** Bitiş ayı dahil, geriye doğru `months` aylık gelir ve gider serisi (eski aydan yeniye). */
export function monthlyTrend(transactions: Transaction[], endYearMonth: string, months = 6): MonthPoint[] {
  const points: MonthPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const yearMonth = shiftYearMonth(endYearMonth, -i);
    const { income, expense } = monthlySummary(transactions, yearMonth);
    const monthIndex = Number(yearMonth.split('-')[1]) - 1;
    points.push({ yearMonth, label: MONTH_LABELS_TR[monthIndex], income, expense });
  }
  return points;
}
