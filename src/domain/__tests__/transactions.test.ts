import { describe, it, expect } from 'vitest';
import {
  accountBalance,
  expenseByCategory,
  monthlySummary,
  netWorth,
  validateTransaction,
  ValidationError,
} from '../transactions';
import type { Account, Transaction } from '../types';

const bank: Account = { id: 'maas', name: 'Maaş', openingBalance: 1000000 };
const cash: Account = { id: 'nakit', name: 'Nakit', openingBalance: 50000 };
const card: Account = { id: 'kart', name: 'Kredi kartı', openingBalance: 0 };

const txs: Transaction[] = [
  { id: '1', type: 'income', amount: 5000000, date: '2026-12-01', accountId: 'maas' },
  { id: '2', type: 'expense', amount: 150000, date: '2026-12-03', accountId: 'nakit', categoryId: 'market' },
  { id: '3', type: 'expense', amount: 80000, date: '2026-12-05', accountId: 'kart', categoryId: 'restoran' },
  // Maaş hesabından nakite transfer: gelir/gider olarak sayılmamalı.
  { id: '4', type: 'transfer', amount: 200000, date: '2026-12-06', accountId: 'maas', toAccountId: 'nakit' },
  // Kredi kartı borç ödemesi: transfer, harcamayı ikinci kez saymamalı.
  { id: '5', type: 'transfer', amount: 80000, date: '2026-12-10', accountId: 'maas', toAccountId: 'kart' },
  { id: '6', type: 'expense', amount: 50000, date: '2026-11-20', accountId: 'nakit', categoryId: 'market' },
];

describe('accountBalance', () => {
  it('gelir, gider ve transferi hesaba doğru yansıtır', () => {
    // Nakit: 50.000 + 200.000 (transfer) - 150.000 - 50.000 = 50.000
    expect(accountBalance(cash, txs)).toBe(50000);
  });

  it('transferde gönderen düşer, alıcı artar', () => {
    expect(accountBalance(bank, txs)).toBe(1000000 + 5000000 - 200000 - 80000);
  });

  it('kart harcaması ile ödemesi birlikte sıfırlanır (çift sayım yok)', () => {
    // Harcama: -80.000, ödeme: +80.000 => 0
    expect(accountBalance(card, txs)).toBe(0);
  });
});

describe('netWorth', () => {
  it('transferler toplam varlığı değiştirmez', () => {
    const withoutTransfers = txs.filter((t) => t.type !== 'transfer');
    const before = netWorth([bank, cash, card], withoutTransfers);
    const after = netWorth([bank, cash, card], txs);
    expect(after).toBe(before);
  });
});

describe('monthlySummary', () => {
  it('yalnızca gelir ve giderleri toplar, transferleri dışlar', () => {
    const summary = monthlySummary(txs, '2026-12');
    expect(summary.income).toBe(5000000);
    expect(summary.expense).toBe(150000 + 80000);
    expect(summary.savings).toBe(5000000 - 230000);
  });

  it('başka ayın işlemlerini almaz', () => {
    const summary = monthlySummary(txs, '2026-11');
    expect(summary.expense).toBe(50000);
    expect(summary.income).toBe(0);
  });
});

describe('expenseByCategory', () => {
  it('kategori bazında gideri toplar', () => {
    expect(expenseByCategory(txs, '2026-12')).toEqual({ market: 150000, restoran: 80000 });
  });
});

describe('validateTransaction', () => {
  const base: Transaction = { id: 'x', type: 'expense', amount: 100, date: '2026-12-01', accountId: 'a' };

  it('geçerli işlemi kabul eder', () => {
    expect(() => validateTransaction(base)).not.toThrow();
  });

  it('sıfır veya ondalıklı tutarı reddeder', () => {
    expect(() => validateTransaction({ ...base, amount: 0 })).toThrow(ValidationError);
    expect(() => validateTransaction({ ...base, amount: 10.5 })).toThrow(ValidationError);
  });

  it('hatalı tarihi reddeder', () => {
    expect(() => validateTransaction({ ...base, date: '01.12.2026' })).toThrow(ValidationError);
  });

  it('transferde hedef hesap zorunlu ve farklı olmalı', () => {
    const transfer: Transaction = { ...base, type: 'transfer' };
    expect(() => validateTransaction(transfer)).toThrow(ValidationError);
    expect(() => validateTransaction({ ...transfer, toAccountId: 'a' })).toThrow(ValidationError);
    expect(() => validateTransaction({ ...transfer, toAccountId: 'b' })).not.toThrow();
  });

  it('gelir/giderde hedef hesap olamaz', () => {
    expect(() => validateTransaction({ ...base, toAccountId: 'b' })).toThrow(ValidationError);
  });
});
