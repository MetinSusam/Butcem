import type { Kurus } from '../utils/money';
import { dateFor } from './cards';
import { MONTH_LABELS_TR, shiftYearMonth } from './charts';

/** Toplamı taksit sayısına böler. Kalan kuruşlar son taksite eklenir; toplam her zaman korunur. */
export function splitInstallments(total: Kurus, count: number): Kurus[] {
  if (!Number.isInteger(total) || total <= 0) throw new Error('Toplam tutar pozitif tam sayı olmalıdır.');
  if (!Number.isInteger(count) || count < 1) throw new Error('Taksit sayısı en az 1 olmalıdır.');
  const base = Math.floor(total / count);
  const parts = Array<number>(count).fill(base);
  parts[count - 1] += total - base * count;
  return parts;
}

/** İlk taksit tarihinden itibaren k. taksit tarihi (0 tabanlı). Ay sonu taşmaları sabitlenir. */
export function installmentDate(firstIso: string, index: number): string {
  const [y, m, d] = firstIso.split('-').map(Number);
  const idx = y * 12 + (m - 1) + index;
  return dateFor(Math.floor(idx / 12), (idx % 12) + 1, d);
}

export interface InstallmentRow {
  group: string;
  num: number;
  count: number;
  title: string;
  accountId: string;
  amount: Kurus;
  date: string;
}

export interface PlanSummary {
  group: string;
  title: string;
  accountId: string;
  count: number;
  total: Kurus;
  /** İlk taksitin tutarı (kalan kuruş son taksitte olabilir). */
  monthlyAmount: Kurus;
  /** Tarihi bugün veya öncesi olan taksit sayısı. */
  paidCount: number;
  remainingAmount: Kurus;
  nextDate?: string;
}

export function summarizePlans(rows: InstallmentRow[], today: string): PlanSummary[] {
  const groups = new Map<string, InstallmentRow[]>();
  for (const r of rows) {
    const list = groups.get(r.group) ?? [];
    list.push(r);
    groups.set(r.group, list);
  }

  const plans: PlanSummary[] = [];
  for (const [group, list] of groups) {
    const sorted = [...list].sort((a, b) => a.num - b.num);
    const first = sorted[0];
    const past = sorted.filter((r) => r.date <= today);
    const future = sorted.filter((r) => r.date > today);
    plans.push({
      group,
      title: first.title,
      accountId: first.accountId,
      count: first.count,
      total: sorted.reduce((s, r) => s + r.amount, 0),
      monthlyAmount: first.amount,
      paidCount: past.length,
      remainingAmount: future.reduce((s, r) => s + r.amount, 0),
      nextDate: future[0]?.date,
    });
  }
  return plans.sort((a, b) => a.title.localeCompare(b.title, 'tr'));
}

export interface ScheduleMonth {
  yearMonth: string;
  label: string;
  amount: Kurus;
}

/** Verilen aydan başlayarak taksitlerin ay bazında toplamı. */
export function monthlySchedule(rows: InstallmentRow[], fromYearMonth: string, months = 12): ScheduleMonth[] {
  const out: ScheduleMonth[] = [];
  for (let i = 0; i < months; i++) {
    const yearMonth = shiftYearMonth(fromYearMonth, i);
    const amount = rows.filter((r) => r.date.startsWith(yearMonth)).reduce((s, r) => s + r.amount, 0);
    const monthIndex = Number(yearMonth.slice(5, 7)) - 1;
    out.push({ yearMonth, label: `${MONTH_LABELS_TR[monthIndex]} ${yearMonth.slice(2, 4)}`, amount });
  }
  return out;
}
