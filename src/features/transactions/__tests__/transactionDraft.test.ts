import { describe, it, expect } from 'vitest';
import { draftFromRecord, draftToInput, emptyDraft } from '../transactionDraft';
import { ValidationError, type TransactionRecord } from '../../../domain';

const base = emptyDraft('acc-1', '2026-12-05');

describe('draftToInput', () => {
  it('geçerli gider taslağından girdi üretir', () => {
    const input = draftToInput({
      ...base,
      amountText: '1.250,50',
      categoryId: 'exp-market',
      description: '  Migros  ',
    });
    expect(input).toMatchObject({
      type: 'expense',
      amount: 125050,
      date: '2026-12-05',
      accountId: 'acc-1',
      categoryId: 'exp-market',
      description: 'Migros',
      recurrence: 'none',
    });
  });

  it('boş veya sıfır tutarı reddeder', () => {
    expect(() => draftToInput({ ...base, amountText: '' })).toThrow(ValidationError);
    expect(() => draftToInput({ ...base, amountText: '0' })).toThrow(ValidationError);
    expect(() => draftToInput({ ...base, amountText: 'abc' })).toThrow(ValidationError);
  });

  it('geçersiz tarihi reddeder', () => {
    expect(() => draftToInput({ ...base, amountText: '10', dateText: '31.02.2026' })).toThrow(ValidationError);
  });

  it('transferde kategori atılır ve hedef hesap eklenir', () => {
    const input = draftToInput({
      ...base,
      type: 'transfer',
      amountText: '200',
      toAccountId: 'acc-2',
      categoryId: 'exp-market',
    });
    expect(input.categoryId).toBeUndefined();
    expect(input.toAccountId).toBe('acc-2');
  });

  it('gelir/giderde hedef hesap yoksayılır', () => {
    const input = draftToInput({ ...base, amountText: '10', toAccountId: 'acc-2' });
    expect(input.toAccountId).toBeUndefined();
  });
});

describe('draftFromRecord', () => {
  it('kayıttan taslak üretir ve geri dönüşümde aynı tutarı verir', () => {
    const record: TransactionRecord = {
      id: 'x',
      type: 'income',
      amount: 125050,
      date: '2026-12-05',
      accountId: 'a',
      categoryId: 'inc-maas',
      description: 'Maaş',
      recurrence: 'monthly',
    };
    const draft = draftFromRecord(record);
    expect(draft.amountText).toBe('1.250,50');
    expect(draft.dateText).toBe('05.12.2026');
    expect(draftToInput(draft)).toMatchObject({ amount: 125050, date: '2026-12-05', recurrence: 'monthly' });
  });
});
