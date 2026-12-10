import type { Account, DebtPayment, Transaction } from './types';
import type { Kurus } from '../utils/money';

export class ValidationError extends Error {}

/**
 * İşlem kaydını doğrular. Geçersizse ValidationError fırlatır.
 * Transferler gelir/gider olarak kaydedilmez; çift sayımı önler.
 */
export function validateTransaction(t: Transaction): void {
  if (!Number.isInteger(t.amount) || t.amount <= 0) {
    throw new ValidationError('Tutar pozitif bir tam sayı (kuruş) olmalıdır.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.date)) {
    throw new ValidationError('Tarih YYYY-MM-DD biçiminde olmalıdır.');
  }
  if (t.type === 'transfer') {
    if (!t.toAccountId) {
      throw new ValidationError('Transfer için hedef hesap gereklidir.');
    }
    if (t.toAccountId === t.accountId) {
      throw new ValidationError('Gönderen ve alıcı hesap aynı olamaz.');
    }
  } else if (t.toAccountId !== undefined) {
    throw new ValidationError('Yalnızca transfer işlemleri hedef hesap içerebilir.');
  }
}

/**
 * Bir hesabın bakiyesi: açılış + gelirler - giderler ± transferler ± borç hareketleri.
 * Borç ödemesi (payable) bakiyeyi düşürür; tahsilat (receivable) artırır. Gider sayılmazlar.
 */
export function accountBalance(
  account: Account,
  transactions: Transaction[],
  debtPayments: DebtPayment[] = [],
): Kurus {
  let balance = account.openingBalance;
  for (const t of transactions) {
    if (t.type === 'income' && t.accountId === account.id) {
      balance += t.amount;
    } else if (t.type === 'expense' && t.accountId === account.id) {
      balance -= t.amount;
    } else if (t.type === 'transfer') {
      if (t.accountId === account.id) balance -= t.amount;
      if (t.toAccountId === account.id) balance += t.amount;
    }
  }
  for (const p of debtPayments) {
    if (p.accountId !== account.id) continue;
    balance += p.direction === 'receivable' ? p.amount : -p.amount;
  }
  return balance;
}

/** Tüm hesapların toplamı. Kredi kartı borcu negatif bakiye olarak yer alır. */
export function netWorth(
  accounts: Account[],
  transactions: Transaction[],
  debtPayments: DebtPayment[] = [],
): Kurus {
  return accounts.reduce((sum, a) => sum + accountBalance(a, transactions, debtPayments), 0);
}

/** "YYYY-MM" ayı için gelir, gider ve tasarruf. Transferler hesaba katılmaz. */
export function monthlySummary(transactions: Transaction[], yearMonth: string) {
  let income = 0;
  let expense = 0;
  for (const t of transactions) {
    if (!t.date.startsWith(yearMonth)) continue;
    if (t.type === 'income') income += t.amount;
    else if (t.type === 'expense') expense += t.amount;
  }
  return { income, expense, savings: income - expense };
}

/** Belirli bir ay için kategori bazında toplam gider. */
export function expenseByCategory(
  transactions: Transaction[],
  yearMonth: string,
): Record<string, Kurus> {
  const result: Record<string, Kurus> = {};
  for (const t of transactions) {
    if (t.type !== 'expense' || !t.date.startsWith(yearMonth)) continue;
    const key = t.categoryId ?? 'diger';
    result[key] = (result[key] ?? 0) + t.amount;
  }
  return result;
}
