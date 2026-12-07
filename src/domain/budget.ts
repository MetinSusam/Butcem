import { percentOf, type Kurus } from '../utils/money';

export type BudgetLevel = 'ok' | 'warn75' | 'warn90' | 'exceeded';

/** Bütçe kullanım seviyesi. %75, %90 ve %100 eşiklerini kontrol eder. */
export function budgetLevel(spent: Kurus, limit: Kurus): BudgetLevel {
  const pct = percentOf(spent, limit);
  if (pct >= 100) return 'exceeded';
  if (pct >= 90) return 'warn90';
  if (pct >= 75) return 'warn75';
  return 'ok';
}

export function budgetUsage(spent: Kurus, limit: Kurus) {
  return {
    percent: percentOf(spent, limit),
    remaining: limit - spent,
    level: budgetLevel(spent, limit),
  };
}
