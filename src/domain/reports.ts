import type { Kurus } from '../utils/money';
import { expenseByCategory, monthlySummary } from './transactions';
import { expenseSlices, shiftYearMonth, type CategorySlice } from './charts';
import type { Transaction } from './types';

export const MONTH_NAMES_TR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
] as const;

/** "2026-12" -> "Aralık 2026" */
export function formatMonthTR(yearMonth: string): string {
  const [year, month] = yearMonth.split('-').map(Number);
  return `${MONTH_NAMES_TR[month - 1]} ${year}`;
}

/**
 * Yüzdelik değişim. Önceki değer 0 ise karşılaştırma anlamsız olduğu için null döner.
 * Eksi bir önceki değerde mutlak değer kullanılır, böylece yön doğru çıkar.
 */
export function percentChange(current: Kurus, previous: Kurus): number | null {
  if (previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export interface MonthTotals {
  income: Kurus;
  expense: Kurus;
  savings: Kurus;
}

export interface MonthReport {
  yearMonth: string;
  current: MonthTotals & { savingsRate: number };
  previous: MonthTotals;
  incomeChange: number | null;
  expenseChange: number | null;
  categories: CategorySlice[];
  transactionCount: number;
}

/** Seçilen ay için rapor. Transferler gelir/gider toplamına girmez. */
export function buildMonthReport(
  transactions: Transaction[],
  yearMonth: string,
  nameOf: (categoryId: string) => string,
): MonthReport {
  const current = monthlySummary(transactions, yearMonth);
  const previous = monthlySummary(transactions, shiftYearMonth(yearMonth, -1));

  return {
    yearMonth,
    current: {
      ...current,
      savingsRate: current.income > 0 ? (current.savings / current.income) * 100 : 0,
    },
    previous: { income: previous.income, expense: previous.expense, savings: previous.savings },
    incomeChange: percentChange(current.income, previous.income),
    expenseChange: percentChange(current.expense, previous.expense),
    categories: expenseSlices(expenseByCategory(transactions, yearMonth), nameOf, Number.MAX_SAFE_INTEGER),
    transactionCount: transactions.filter((t) => t.date.startsWith(yearMonth)).length,
  };
}
