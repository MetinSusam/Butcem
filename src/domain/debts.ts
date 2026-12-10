import type { Kurus } from '../utils/money';
import { formatTL } from '../utils/money';
import type { Debt, DebtPayment } from './types';
import { ValidationError } from './transactions';

export interface DebtTotals {
  /** Kalan borç (ödenecek). */
  payable: Kurus;
  /** Kalan alacak (tahsil edilecek). */
  receivable: Kurus;
}

export interface PersonSummary {
  person: string;
  payable: Kurus;
  receivable: Kurus;
  /** Pozitif: bu kişiden alacağınız var. Negatif: bu kişiye borcunuz var. */
  net: Kurus;
}

export function paidOf(debt: Debt, payments: DebtPayment[]): Kurus {
  return payments.filter((p) => p.debtId === debt.id).reduce((sum, p) => sum + p.amount, 0);
}

export function remainingOf(debt: Debt, payments: DebtPayment[]): Kurus {
  return debt.principal - paidOf(debt, payments);
}

export function debtTotals(debts: Debt[], payments: DebtPayment[]): DebtTotals {
  const totals: DebtTotals = { payable: 0, receivable: 0 };
  for (const debt of debts) {
    const remaining = remainingOf(debt, payments);
    if (remaining <= 0) continue;
    totals[debt.direction] += remaining;
  }
  return totals;
}

/** Kişi bazında toplamlar. En büyük net tutar en üstte. */
export function debtsByPerson(debts: Debt[], payments: DebtPayment[]): PersonSummary[] {
  const map = new Map<string, PersonSummary>();
  for (const debt of debts) {
    const entry = map.get(debt.person) ?? { person: debt.person, payable: 0, receivable: 0, net: 0 };
    const remaining = Math.max(0, remainingOf(debt, payments));
    entry[debt.direction] += remaining;
    map.set(debt.person, entry);
  }
  return [...map.values()]
    .map((e) => ({ ...e, net: e.receivable - e.payable }))
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net) || a.person.localeCompare(b.person, 'tr'));
}

/** Net varlık = hesap bakiyeleri + kalan alacaklar - kalan borçlar. */
export function netWorthWithDebts(accountsTotal: Kurus, totals: DebtTotals): Kurus {
  return accountsTotal + totals.receivable - totals.payable;
}

/** Ödeme/tahsilat tutarının kalan borcu aşmadığını ve borcun açık olduğunu denetler. */
export function validatePayment(debt: Debt, payments: DebtPayment[], amount: Kurus): void {
  const remaining = remainingOf(debt, payments);
  if (remaining <= 0) {
    throw new ValidationError('Bu borç zaten kapanmış.');
  }
  if (amount > remaining) {
    throw new ValidationError(`Tutar kalan borçtan (${formatTL(remaining)}) büyük olamaz.`);
  }
}
