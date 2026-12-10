import { describe, it, expect } from 'vitest';
import { accountBalance } from '../transactions';
import { buildDashboard } from '../dashboard';
import {
  debtTotals,
  debtsByPerson,
  netWorthWithDebts,
  remainingOf,
  validatePayment,
} from '../debts';
import type { Account, Debt, DebtPayment } from '../types';
import { ValidationError } from '../transactions';

const bank: Account = { id: 'banka', name: 'Banka', openingBalance: 1000000 };

const debts: Debt[] = [
  { id: 'd1', direction: 'payable', person: 'Ali', principal: 500000 },
  { id: 'd2', direction: 'receivable', person: 'Ali', principal: 200000 },
  { id: 'd3', direction: 'receivable', person: 'Ayşe', principal: 100000 },
];

const payments: DebtPayment[] = [
  { id: 'p1', debtId: 'd1', direction: 'payable', accountId: 'banka', amount: 100000, date: '2026-12-02' },
  { id: 'p2', debtId: 'd2', direction: 'receivable', accountId: 'banka', amount: 50000, date: '2026-12-03' },
];

describe('kalan borç ve toplamlar', () => {
  it('kalan tutar anaparadan ödemeler düşülerek bulunur', () => {
    expect(remainingOf(debts[0], payments)).toBe(400000);
    expect(remainingOf(debts[1], payments)).toBe(150000);
  });

  it('toplam kalan borç ve kalan alacağı verir', () => {
    expect(debtTotals(debts, payments)).toEqual({ payable: 400000, receivable: 250000 });
  });

  it('kişi bazında net durumu verir ve en büyük net tutarı üste koyar', () => {
    const summary = debtsByPerson(debts, payments);
    expect(summary).toEqual([
      { person: 'Ali', payable: 400000, receivable: 150000, net: -250000 },
      { person: 'Ayşe', payable: 0, receivable: 100000, net: 100000 },
    ]);
  });
});

describe('borç hareketlerinin bakiye ve net varlık etkisi', () => {
  it('borç ödemesi hesabı düşürür, tahsilat artırır', () => {
    expect(accountBalance(bank, [], payments)).toBe(1000000 - 100000 + 50000);
  });

  it('net varlık borç ödemesiyle değişmez', () => {
    const totalBefore = netWorthWithDebts(
      accountBalance(bank, [], []),
      debtTotals(debts, []),
    );
    const totalAfter = netWorthWithDebts(
      accountBalance(bank, [], [payments[0]]),
      debtTotals(debts, [payments[0]]),
    );
    expect(totalAfter).toBe(totalBefore);
  });

  it('ana sayfa özeti borç ve alacakları varlık ve borca ekler', () => {
    const totals = debtTotals(debts, payments);
    const summary = buildDashboard([950000], [], '2026-12', totals);
    expect(summary.totalAssets).toBe(950000 + 250000);
    expect(summary.totalDebts).toBe(400000);
    expect(summary.netWorth).toBe(800000);
  });
});

describe('ödeme doğrulaması', () => {
  it('kalan borçtan fazla ödeme reddedilir, tam kapatma kabul edilir', () => {
    expect(() => validatePayment(debts[0], payments, 400001)).toThrow(ValidationError);
    expect(() => validatePayment(debts[0], payments, 400000)).not.toThrow();
  });

  it('kapanmış borca ödeme reddedilir', () => {
    const closed: DebtPayment[] = [
      { id: 'x', debtId: 'd1', direction: 'payable', accountId: 'banka', amount: 500000, date: '2026-12-01' },
    ];
    expect(() => validatePayment(debts[0], closed, 1)).toThrow(ValidationError);
  });
});
