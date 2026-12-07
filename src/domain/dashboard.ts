import type { Kurus } from '../utils/money';
import { expenseByCategory, monthlySummary } from './transactions';
import type { Transaction } from './types';

export interface DashboardSummary {
  /** Pozitif bakiyeli hesapların toplamı. */
  totalAssets: Kurus;
  /** Negatif bakiyeli hesapların (örn. kredi kartı borcu) mutlak toplamı. */
  totalDebts: Kurus;
  netWorth: Kurus;
  monthlyIncome: Kurus;
  monthlyExpense: Kurus;
  monthlySavings: Kurus;
  /** Tasarruf oranı (yüzde). Gelir yoksa 0. */
  savingsRate: number;
  expenseByCategory: Record<string, Kurus>;
}

/** Ana sayfa özetini hesaplar. Girdiler hesap bakiyeleri ve işlemlerdir. */
export function buildDashboard(
  accountBalances: Kurus[],
  transactions: Transaction[],
  yearMonth: string,
): DashboardSummary {
  let totalAssets = 0;
  let totalDebts = 0;
  for (const balance of accountBalances) {
    if (balance > 0) totalAssets += balance;
    else if (balance < 0) totalDebts += -balance;
  }

  const { income, expense, savings } = monthlySummary(transactions, yearMonth);

  return {
    totalAssets,
    totalDebts,
    netWorth: totalAssets - totalDebts,
    monthlyIncome: income,
    monthlyExpense: expense,
    monthlySavings: savings,
    savingsRate: income > 0 ? (savings / income) * 100 : 0,
    expenseByCategory: expenseByCategory(transactions, yearMonth),
  };
}
