import { describe, it, expect, beforeEach } from 'vitest';
import type { SqlDb } from '../db/types';
import { createMemoryDb } from './memoryDb';
import { prepareDatabase } from '../db/bootstrap';
import { AccountRepository } from '../repositories/accounts';
import { CreditCardRepository } from '../repositories/cards';
import { InstallmentRepository } from '../repositories/installments';
import { TransactionRepository } from '../repositories/transactions';
import { cardStatus, summarizePlans, ValidationError } from '../../domain';

let db: SqlDb;
let accounts: AccountRepository;
let installments: InstallmentRepository;
let txs: TransactionRepository;

beforeEach(async () => {
  db = await createMemoryDb();
  await prepareDatabase(db);
  accounts = new AccountRepository(db);
  installments = new InstallmentRepository(db);
  txs = new TransactionRepository(db);
});

describe('taksit planı', () => {
  it('her taksit için ayrı gider kaydı oluşturur ve toplam korunur', async () => {
    const card = await accounts.create({ name: 'Bonus', type: 'credit_card', openingBalance: 0 });
    const group = await installments.createPlan({
      title: 'Eğitim',
      total: 100000,
      count: 3,
      firstDate: '2026-12-05',
      accountId: card.id,
      categoryId: 'exp-egitim',
    });

    const rows = await installments.listRows();
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.group === group)).toBe(true);
    expect(rows.reduce((s, r) => s + r.amount, 0)).toBe(100000);
    expect(rows.map((r) => r.date)).toEqual(['2026-12-05', '2027-01-05', '2027-02-05']);

    const all = await txs.list();
    expect(all[0].description).toBe('Eğitim (1/3)');
  });

  it('taksit sayısı 2den küçük veya 120den büyük olamaz', async () => {
    const acc = await accounts.create({ name: 'Banka', type: 'bank', openingBalance: 0 });
    const base = { title: 'X', total: 1000, firstDate: '2026-12-05', accountId: acc.id, categoryId: 'exp-egitim' };
    await expect(installments.createPlan({ ...base, count: 1 })).rejects.toThrow(ValidationError);
    await expect(installments.createPlan({ ...base, count: 121 })).rejects.toThrow(ValidationError);
  });

  it('gider olmayan kategoriyle taksit oluşturulamaz', async () => {
    const acc = await accounts.create({ name: 'Banka', type: 'bank', openingBalance: 0 });
    await expect(
      installments.createPlan({ title: 'X', total: 1000, count: 2, firstDate: '2026-12-05', accountId: acc.id, categoryId: 'inc-maas' }),
    ).rejects.toThrow(ValidationError);
  });

  it('kart borcu gelecek taksitleri de içerir, ekstre borcu yalnızca kesilen taksitleri', async () => {
    const card = await accounts.create({ name: 'Bonus', type: 'credit_card', openingBalance: 0 });
    await new CreditCardRepository(db).save({ accountId: card.id, bankName: '', limit: 1000000, statementDay: 5, dueDay: 10 });
    await installments.createPlan({ title: 'Eğitim', total: 300000, count: 3, firstDate: '2026-12-05', accountId: card.id, categoryId: 'exp-egitim' });

    const [settings] = [{ limit: 1000000, statementDay: 5, dueDay: 10 }];
    const status = cardStatus(card, settings, await txs.list(), [], '2026-12-07');
    expect(status.debt).toBe(300000);
    expect(status.statementDebt).toBe(100000);
  });

  it('plan özeti geçen ve kalan taksitleri gösterir', async () => {
    const acc = await accounts.create({ name: 'Banka', type: 'bank', openingBalance: 0 });
    await installments.createPlan({ title: 'Kredi', total: 300000, count: 3, firstDate: '2026-11-05', accountId: acc.id, categoryId: 'exp-kredi-taksit' });
    const [plan] = summarizePlans(await installments.listRows(), '2026-12-07');
    expect(plan).toMatchObject({ paidCount: 2, remainingAmount: 100000, nextDate: '2027-01-05' });
  });

  it('taksitli kayıt tek tek silinemez veya değiştirilemez, plan silinebilir', async () => {
    const acc = await accounts.create({ name: 'Banka', type: 'bank', openingBalance: 0 });
    const group = await installments.createPlan({ title: 'Kredi', total: 3000, count: 3, firstDate: '2026-12-05', accountId: acc.id, categoryId: 'exp-kredi-taksit' });
    const first = (await txs.list())[0];

    await expect(txs.delete(first.id)).rejects.toThrow(ValidationError);
    await expect(txs.update(first.id, { amount: 1 })).rejects.toThrow(ValidationError);

    await installments.deletePlan(group);
    expect(await installments.listRows()).toHaveLength(0);
    expect(await txs.list()).toHaveLength(0);
  });
});
