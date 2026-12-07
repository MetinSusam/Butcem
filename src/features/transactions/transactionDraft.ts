import { ValidationError, type TransactionType } from '../../domain';
import type { NewTransaction, Recurrence, TransactionRecord } from '../../data/repositories/transactions';
import { parseTL, formatTL } from '../../utils/money';
import { formatDateTR, parseDateTR } from '../../utils/date';

/** Formdaki metin alanlarını tutan taslak. Tutar ve tarih kullanıcı biçimindedir (1.250,50 / 05.12.2026). */
export interface TransactionDraft {
  type: TransactionType;
  amountText: string;
  dateText: string;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  description: string;
  note: string;
  recurrence: Recurrence;
}

export function emptyDraft(accountId: string, todayIso: string): TransactionDraft {
  return {
    type: 'expense',
    amountText: '',
    dateText: formatDateTR(todayIso),
    accountId,
    toAccountId: undefined,
    categoryId: undefined,
    description: '',
    note: '',
    recurrence: 'none',
  };
}

/** Taslağı, repository'ye gidecek doğrulanmış girdiye çevirir. Hata varsa ValidationError fırlatır. */
export function draftToInput(d: TransactionDraft): NewTransaction {
  const amount = parseTL(d.amountText);
  if (amount === null || amount <= 0) {
    throw new ValidationError('Tutar geçerli bir TL değeri olmalıdır (örn. 1.250,50).');
  }
  const date = parseDateTR(d.dateText);
  if (!date) {
    throw new ValidationError('Tarih GG.AA.YYYY biçiminde olmalıdır (örn. 05.12.2026).');
  }

  const isTransfer = d.type === 'transfer';
  return {
    type: d.type,
    amount,
    date,
    accountId: d.accountId,
    toAccountId: isTransfer ? d.toAccountId : undefined,
    categoryId: isTransfer ? undefined : d.categoryId || undefined,
    description: d.description.trim() || undefined,
    note: d.note.trim() || undefined,
    recurrence: d.recurrence,
  };
}

/** Kayıtlı bir işlemi düzenleme taslağına çevirir (draftToInput'un tersi). */
export function draftFromRecord(t: TransactionRecord): TransactionDraft {
  return {
    type: t.type,
    amountText: formatTL(t.amount).replace(' ₺', ''),
    dateText: formatDateTR(t.date),
    accountId: t.accountId,
    toAccountId: t.toAccountId,
    categoryId: t.categoryId,
    description: t.description ?? '',
    note: t.note ?? '',
    recurrence: t.recurrence,
  };
}
