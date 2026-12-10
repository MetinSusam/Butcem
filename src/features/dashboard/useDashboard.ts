import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useDb } from '../../data/DbContext';
import { AccountRepository } from '../../data/repositories/accounts';
import { TransactionRepository } from '../../data/repositories/transactions';
import { CategoryRepository } from '../../data/repositories/categories';
import { DebtRepository } from '../../data/repositories/debts';
import { BudgetRepository } from '../../data/repositories/budgets';
import {
  buildDashboard,
  budgetOverview,
  debtTotals,
  expenseSlices,
  type BudgetOverview,
  monthlyTrend,
  type CategorySlice,
  type DashboardSummary,
  type MonthPoint,
} from '../../domain';
import type { TransactionType } from '../../domain';
import { currentYearMonth } from '../../utils/date';

export interface RecentItem {
  id: string;
  type: TransactionType;
  amount: number;
  date: string;
  description?: string;
  categoryName?: string;
  accountName: string;
}

export interface DashboardData {
  summary: DashboardSummary;
  recent: RecentItem[];
  slices: CategorySlice[];
  trend: MonthPoint[];
  budget: BudgetOverview;
}

/** Ana sayfa verilerini veritabanından yükler. Ekran her odaklandığında yeniden yükler. */
export function useDashboard() {
  const db = useDb();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const accounts = await new AccountRepository(db).listWithBalances();
      const transactions = await new TransactionRepository(db).list();
      const categories = await new CategoryRepository(db).list();
      const debtRepo = new DebtRepository(db);
      const totals = debtTotals(await debtRepo.list(), await debtRepo.listPayments());

      const categoryNames = new Map(categories.map((c) => [c.id, c.name]));
      const accountNames = new Map(accounts.map((a) => [a.id, a.name]));
      const thisMonth = currentYearMonth(new Date());

      const summary = buildDashboard(accounts.map((a) => a.balance), transactions, thisMonth, totals);

      const recent: RecentItem[] = [...transactions]
        .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
        .slice(0, 10)
        .map((t) => ({
          id: t.id,
          type: t.type,
          amount: t.amount,
          date: t.date,
          description: t.description,
          categoryName: t.categoryId ? categoryNames.get(t.categoryId) : undefined,
          accountName: accountNames.get(t.accountId) ?? '',
        }));

      const slices = expenseSlices(summary.expenseByCategory, (key) => categoryNames.get(key) ?? 'Diğer');
      const trend = monthlyTrend(transactions, thisMonth, 6);

      const budgetLines = await new BudgetRepository(db).listForMonth(thisMonth);
      const budget = budgetOverview(budgetLines, summary.expenseByCategory);

      setData({ summary, recent, slices, trend, budget });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Veriler yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return { data, error, loading, reload: load };
}
