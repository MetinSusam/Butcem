import type { Kurus } from '../utils/money';

export type TransactionType = 'income' | 'expense' | 'transfer';

export interface Account {
  id: string;
  name: string;
  /** Açılış bakiyesi (kuruş). Kredi kartı gibi borç hesaplarında negatif olabilir. */
  openingBalance: Kurus;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  /** Pozitif tam sayı, kuruş cinsinden. */
  amount: Kurus;
  /** ISO biçimi: YYYY-MM-DD */
  date: string;
  /** Gelir ve gider için işlemin yapıldığı hesap. Transfer için gönderen hesap. */
  accountId: string;
  /** Yalnızca transfer için alıcı hesap. */
  toAccountId?: string;
  categoryId?: string;
  description?: string;
}
