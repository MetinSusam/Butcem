import { describe, it, expect } from 'vitest';
import { cardStatus, cutoffsAround, dateFor, dueDateAfter } from '../cards';
import type { Account, Transaction } from '../types';

describe('dateFor', () => {
  it('ay sonunu aşan günü ayın son gününe sabitler', () => {
    expect(dateFor(2027, 2, 31)).toBe('2027-02-28');
    expect(dateFor(2028, 2, 31)).toBe('2028-02-29');
    expect(dateFor(2026, 12, 5)).toBe('2026-12-05');
  });
});

describe('cutoffsAround', () => {
  it('kesim gününden önceyse bir önceki ayın kesimini son kesim sayar', () => {
    expect(cutoffsAround('2026-12-03', 5)).toEqual({ lastCutoff: '2026-11-05', nextCutoff: '2026-12-05' });
  });

  it('kesim gününden sonraysa bu ayın kesimini son kesim sayar', () => {
    expect(cutoffsAround('2026-12-07', 5)).toEqual({ lastCutoff: '2026-12-05', nextCutoff: '2027-01-05' });
  });

  it('kesim gününün kendisi de kesimdir', () => {
    expect(cutoffsAround('2026-12-05', 5)).toEqual({ lastCutoff: '2026-12-05', nextCutoff: '2027-01-05' });
  });
});

describe('dueDateAfter', () => {
  it('kesimden sonraki ilk son ödeme gününü verir', () => {
    expect(dueDateAfter('2026-12-05', 10)).toBe('2026-12-10');
  });

  it('son ödeme günü kesimden önceyse sonraki aya geçer', () => {
    expect(dueDateAfter('2026-12-05', 3)).toBe('2027-01-03');
  });

  it('şubat kesiminde son ödeme doğru hesaplanır', () => {
    expect(dueDateAfter('2027-02-28', 28)).toBe('2027-03-28');
  });
});

describe('cardStatus', () => {
  const card: Account = { id: 'kart', name: 'Bonus', openingBalance: 0 };
  const settings = { limit: 1000000, statementDay: 5, dueDay: 10 };
  const txs: Transaction[] = [
    { id: '1', type: 'expense', amount: 80000, date: '2026-11-20', accountId: 'kart', categoryId: 'exp-restoran' },
    { id: '2', type: 'transfer', amount: 50000, date: '2026-12-03', accountId: 'maas', toAccountId: 'kart' },
    { id: '3', type: 'expense', amount: 30000, date: '2026-12-06', accountId: 'kart', categoryId: 'exp-restoran' },
  ];

  it('toplam borç, kullanılabilir limit ve son ekstre borcunu hesaplar', () => {
    const s = cardStatus(card, settings, txs, [], '2026-12-07');
    expect(s.debt).toBe(60000);
    expect(s.available).toBe(940000);
    expect(s.statementDebt).toBe(30000);
    expect(s.lastCutoff).toBe('2026-12-05');
    expect(s.nextCutoff).toBe('2027-01-05');
    expect(s.dueDate).toBe('2026-12-10');
  });

  it('kart ödemesi borcu düşürür; tam ödemede borç sıfırlanır', () => {
    const paid: Transaction[] = [
      ...txs,
      { id: '4', type: 'transfer', amount: 60000, date: '2026-12-08', accountId: 'maas', toAccountId: 'kart' },
    ];
    const s = cardStatus(card, settings, paid, [], '2026-12-09');
    expect(s.debt).toBe(0);
    expect(s.available).toBe(1000000);
  });

  it('limit aşıldığında kullanılabilir limit negatif olur', () => {
    const big: Transaction[] = [
      { id: '5', type: 'expense', amount: 1200000, date: '2026-12-01', accountId: 'kart', categoryId: 'exp-alisveris' },
    ];
    const s = cardStatus(card, settings, big, [], '2026-12-02');
    expect(s.available).toBe(1000000 - 1200000);
  });
});
