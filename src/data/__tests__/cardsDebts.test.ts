import { describe, it, expect, beforeEach } from 'vitest';
import type { SqlDb } from '../db/types';
import { createMemoryDb } from './memoryDb';
import { prepareDatabase } from '../db/bootstrap';
import { AccountRepository } from '../repositories/accounts';
import { CreditCardRepository } from '../repositories/cards';
import { DebtRepository } from '../repositories/debts';
import { debtTotals, netWorthWithDebts, ValidationError } from '../../domain';

let db: SqlDb;
let accounts: AccountRepository;
let cards: CreditCardRepository;
let debts: DebtRepository;

beforeEach(async () => {
  db = await createMemoryDb();
  await prepareDatabase(db);
  accounts = new AccountRepository(db);
  cards = new CreditCardRepository(db);
  debts = new DebtRepository(db);
});

async function accountTotal(): Promise<number> {
  return (await accounts.listWithBalances()).reduce((s, a) => s + a.balance, 0);
}

async function balanceOf(id: string): Promise<number> {
  return (await accounts.listWithBalances()).find((a) => a.id === id)!.balance;
}

async function netWorth(): Promise<number> {
  return netWorthWithDebts(await accountTotal(), debtTotals(await debts.list(), await debts.listPayments()));
}

describe('kredi kartı kaydı', () => {
  it('kart bilgisi yalnızca kredi kartı hesabına eklenir', async () => {
    const bank = await accounts.create({ name: 'Banka', type: 'bank', openingBalance: 0 });
    await expect(
      cards.save({ accountId: bank.id, bankName: 'X', limit: 100, statementDay: 5, dueDay: 10, }),
    ).rejects.toThrow(ValidationError);
  });

  it('ekstre ve son ödeme günü 1-31 aralığında olmalı', async () => {
    const card = await accounts.create({ name: 'Kart', type: 'credit_card', openingBalance: 0 });
    await expect(
      cards.save({ accountId: card.id, bankName: '', limit: 100, statementDay: 0, dueDay: 10 }),
    ).rejects.toThrow(ValidationError);
    await expect(
      cards.save({ accountId: card.id, bankName: '', limit: 100, statementDay: 5, dueDay: 32 }),
    ).rejects.toThrow(ValidationError);
  });

  it('kart bilgisi güncellenir ve hesap silinince birlikte silinir', async () => {
    const card = await accounts.create({ name: 'Bonus', type: 'credit_card', openingBalance: 0 });
    await cards.save({ accountId: card.id, bankName: 'Garanti', limit: 1000000, statementDay: 5, dueDay: 10 });
    await cards.save({ accountId: card.id, bankName: 'Garanti', limit: 1200000, statementDay: 5, dueDay: 10 });
    expect((await cards.get(card.id))!.limit).toBe(1200000);

    await accounts.delete(card.id);
    expect(await cards.get(card.id)).toBeNull();
  });

  it('kart kaydı varken hesap türü değiştirilemez', async () => {
    const card = await accounts.create({ name: 'Bonus', type: 'credit_card', openingBalance: 0 });
    await cards.save({ accountId: card.id, bankName: '', limit: 100, statementDay: 5, dueDay: 10 });
    await expect(accounts.update(card.id, { type: 'bank' })).rejects.toThrow(ValidationError);
  });
});

describe('borç ve alacak', () => {
  it('boş kişi adı ve sıfır tutar reddedilir', async () => {
    await expect(debts.create({ direction: 'payable', person: '  ', principal: 100 })).rejects.toThrow(ValidationError);
    await expect(debts.create({ direction: 'payable', person: 'Ali', principal: 0 })).rejects.toThrow(ValidationError);
  });

  it('borç ödemesi hesabı düşürür ama net varlığı değiştirmez', async () => {
    const bank = await accounts.create({ name: 'Banka', type: 'bank', openingBalance: 1000000 });
    const debt = await debts.create({ direction: 'payable', person: 'Ali', principal: 500000 });
    const before = await netWorth();

    await debts.addPayment(debt.id, { accountId: bank.id, amount: 100000, date: '2026-12-02' });

    expect(await balanceOf(bank.id)).toBe(900000);
    expect(await netWorth()).toBe(before);
  });

  it('alacak tahsilatı hesabı artırır', async () => {
    const bank = await accounts.create({ name: 'Banka', type: 'bank', openingBalance: 1000000 });
    const debt = await debts.create({ direction: 'receivable', person: 'Ayşe', principal: 200000 });
    await debts.addPayment(debt.id, { accountId: bank.id, amount: 50000, date: '2026-12-03' });
    expect(await balanceOf(bank.id)).toBe(1050000);
  });

  it('kalan borçtan fazla ödeme reddedilir', async () => {
    const bank = await accounts.create({ name: 'Banka', type: 'bank', openingBalance: 1000000 });
    const debt = await debts.create({ direction: 'payable', person: 'Ali', principal: 500000 });
    await expect(
      debts.addPayment(debt.id, { accountId: bank.id, amount: 500001, date: '2026-12-02' }),
    ).rejects.toThrow(ValidationError);
  });

  it('ödemesi olan borç silinemez, ödemeler silinince silinebilir', async () => {
    const bank = await accounts.create({ name: 'Banka', type: 'bank', openingBalance: 1000000 });
    const debt = await debts.create({ direction: 'payable', person: 'Ali', principal: 500000 });
    const payment = await debts.addPayment(debt.id, { accountId: bank.id, amount: 100000, date: '2026-12-02' });

    await expect(debts.delete(debt.id)).rejects.toThrow(ValidationError);
    await debts.deletePayment(payment.id);
    await debts.delete(debt.id);
    expect(await debts.list()).toHaveLength(0);
  });

  it('borç ödemesi olan hesap silinemez', async () => {
    const bank = await accounts.create({ name: 'Banka', type: 'bank', openingBalance: 1000000 });
    const debt = await debts.create({ direction: 'payable', person: 'Ali', principal: 500000 });
    await debts.addPayment(debt.id, { accountId: bank.id, amount: 100000, date: '2026-12-02' });
    await expect(accounts.delete(bank.id)).rejects.toThrow(ValidationError);
  });

  it('anapara ödenen tutarın altına düşürülemez', async () => {
    const bank = await accounts.create({ name: 'Banka', type: 'bank', openingBalance: 1000000 });
    const debt = await debts.create({ direction: 'payable', person: 'Ali', principal: 500000 });
    await debts.addPayment(debt.id, { accountId: bank.id, amount: 100000, date: '2026-12-02' });
    await expect(
      debts.update(debt.id, { direction: 'payable', person: 'Ali', principal: 50000 }),
    ).rejects.toThrow(ValidationError);
  });
});
