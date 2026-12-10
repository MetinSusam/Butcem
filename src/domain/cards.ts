import type { Kurus } from '../utils/money';
import type { Account, DebtPayment, Transaction } from './types';
import { accountBalance } from './transactions';

export interface CardSettings {
  limit: Kurus;
  /** Hesap kesim günü (1-31). Ay kısaysa ayın son gününe sabitlenir. */
  statementDay: number;
  /** Son ödeme günü (1-31). */
  dueDay: number;
}

export interface CardStatus {
  /** Toplam borç (bugünkü bakiyenin eksi kısmı). */
  debt: Kurus;
  /** Kullanılabilir limit = limit - toplam borç. Negatifse limit aşılmıştır. */
  available: Kurus;
  /** Son kesim tarihindeki borç: bu borç son ödeme tarihinde ödenmelidir. */
  statementDebt: Kurus;
  lastCutoff: string;
  nextCutoff: string;
  dueDate: string;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

function daysInMonth(year: number, month: number): number {
  // month 1-based: gün 0 bir önceki ayın son günüdür, bu nedenle bu ayın sonunu verir.
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function addMonth(year: number, month: number, delta: number): [number, number] {
  const index = year * 12 + (month - 1) + delta;
  return [Math.floor(index / 12), (index % 12) + 1];
}

/** Verilen yıl/ay (1-12) ve gün için YYYY-MM-DD üretir; gün ayı aşarsa ayın son gününe sabitlenir. */
export function dateFor(year: number, month: number, day: number): string {
  const d = Math.min(day, daysInMonth(year, month));
  return `${year}-${pad2(month)}-${pad2(d)}`;
}

/** Bugüne göre son kesim (bugün dahil) ve bir sonraki kesim tarihleri. */
export function cutoffsAround(today: string, statementDay: number): { lastCutoff: string; nextCutoff: string } {
  const [y, m] = today.split('-').map(Number);
  const thisCutoff = dateFor(y, m, statementDay);
  if (today >= thisCutoff) {
    const [ny, nm] = addMonth(y, m, 1);
    return { lastCutoff: thisCutoff, nextCutoff: dateFor(ny, nm, statementDay) };
  }
  const [py, pm] = addMonth(y, m, -1);
  return { lastCutoff: dateFor(py, pm, statementDay), nextCutoff: thisCutoff };
}

/** Kesim tarihinden sonraki ilk son ödeme tarihi. */
export function dueDateAfter(cutoff: string, dueDay: number): string {
  let [y, m] = cutoff.split('-').map(Number);
  for (let i = 0; i < 3; i++) {
    const candidate = dateFor(y, m, dueDay);
    if (candidate > cutoff) return candidate;
    [y, m] = addMonth(y, m, 1);
  }
  throw new Error('Son ödeme tarihi hesaplanamadı.');
}

/** Kredi kartı durumu: toplam borç, kullanılabilir limit, son ekstre borcu ve tarihler. */
export function cardStatus(
  account: Account,
  card: CardSettings,
  transactions: Transaction[],
  debtPayments: DebtPayment[],
  today: string,
): CardStatus {
  const { lastCutoff, nextCutoff } = cutoffsAround(today, card.statementDay);

  const balance = accountBalance(account, transactions, debtPayments);
  const debt = Math.max(0, -balance);

  const statementBalance = accountBalance(
    account,
    transactions.filter((t) => t.date <= lastCutoff),
    debtPayments.filter((p) => p.date <= lastCutoff),
  );

  return {
    debt,
    available: card.limit - debt,
    statementDebt: Math.max(0, -statementBalance),
    lastCutoff,
    nextCutoff,
    dueDate: dueDateAfter(lastCutoff, card.dueDay),
  };
}
