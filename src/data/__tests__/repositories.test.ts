import { describe, it, expect, beforeEach } from 'vitest';
import type { SqlDb } from '../db/types';
import { createMemoryDb } from './memoryDb';
import { prepareDatabase } from '../db/bootstrap';
import { migrate } from '../db/migrate';
import { MIGRATIONS } from '../db/migrations';
import { AccountRepository } from '../repositories/accounts';
import { TransactionRepository } from '../repositories/transactions';
import { CategoryRepository } from '../repositories/categories';
import { monthlySummary, netWorth, ValidationError } from '../../domain';

let db: SqlDb;
let accounts: AccountRepository;
let txs: TransactionRepository;
let categories: CategoryRepository;

beforeEach(async () => {
  db = await createMemoryDb();
  await prepareDatabase(db);
  accounts = new AccountRepository(db);
  txs = new TransactionRepository(db);
  categories = new CategoryRepository(db);
});

async function seedAccounts() {
  const bank = await accounts.create({ name: 'Maaş hesabı', type: 'bank', openingBalance: 1000000 });
  const cash = await accounts.create({ name: 'Nakit', type: 'cash', openingBalance: 50000 });
  const card = await accounts.create({ name: 'Kredi kartı', type: 'credit_card', openingBalance: 0 });
  return { bank, cash, card };
}

describe('veritabanı kurulumu', () => {
  it('şema sürümünü ayarlar ve varsayılan kategorileri ekler', async () => {
    const [row] = await db.all<{ user_version: number }>('PRAGMA user_version');
    expect(row.user_version).toBe(MIGRATIONS[MIGRATIONS.length - 1].version);
    expect((await categories.list('income')).length).toBe(7);
    expect((await categories.list('expense')).length).toBe(20);
  });

  it('kurulum iki kez çalışsa da veriyi çoğaltmaz', async () => {
    await prepareDatabase(db);
    await migrate(db);
    expect((await categories.list()).length).toBe(27);
  });
});

describe('hesaplar', () => {
  it('oluşturma, listeleme, güncelleme', async () => {
    const { bank } = await seedAccounts();
    expect((await accounts.list()).length).toBe(3);

    const updated = await accounts.update(bank.id, { name: 'Ana hesap' });
    expect(updated.name).toBe('Ana hesap');
    expect((await accounts.get(bank.id)).name).toBe('Ana hesap');
  });

  it('boş ad ve geçersiz tür reddedilir', async () => {
    await expect(accounts.create({ name: '  ', type: 'cash', openingBalance: 0 })).rejects.toThrow(ValidationError);
    await expect(
      accounts.create({ name: 'X', type: 'altin' as 'cash', openingBalance: 0 }),
    ).rejects.toThrow(ValidationError);
  });

  it('hareketi olan hesap silinemez, hareketsiz hesap silinir', async () => {
    const { cash } = await seedAccounts();
    await txs.create({ type: 'expense', amount: 1000, date: '2026-12-03', accountId: cash.id, categoryId: 'exp-market' });
    await expect(accounts.delete(cash.id)).rejects.toThrow(ValidationError);

    const { bank } = { bank: (await accounts.list()).find((a) => a.name === 'Maaş hesabı')! };
    await accounts.delete(bank.id);
    expect((await accounts.list()).some((a) => a.id === bank.id)).toBe(false);
  });
});

describe('işlemler ve bakiyeler', () => {
  it('gelir ve gider bakiyeleri doğru değiştirir', async () => {
    const { bank, cash } = await seedAccounts();
    await txs.create({ type: 'income', amount: 5000000, date: '2026-12-01', accountId: bank.id, categoryId: 'inc-maas' });
    await txs.create({ type: 'expense', amount: 150000, date: '2026-12-03', accountId: cash.id, categoryId: 'exp-market' });

    const balances = Object.fromEntries((await accounts.listWithBalances()).map((a) => [a.id, a.balance]));
    expect(balances[bank.id]).toBe(6000000);
    expect(balances[cash.id]).toBe(-100000);
  });

  it('silinen işlem bakiyeyi geri alır', async () => {
    const { cash } = await seedAccounts();
    const expense = await txs.create({ type: 'expense', amount: 150000, date: '2026-12-03', accountId: cash.id, categoryId: 'exp-market' });
    await txs.delete(expense.id);
    const [c] = (await accounts.listWithBalances()).filter((a) => a.id === cash.id);
    expect(c.balance).toBe(50000);
  });

  it('transfer tek kayıt olarak saklanır, iki hesabı doğru etkiler, gelir/gider sayılmaz', async () => {
    const { bank, cash } = await seedAccounts();
    const before = await netWorth(await accounts.list(), await txs.list());

    await txs.create({ type: 'transfer', amount: 200000, date: '2026-12-06', accountId: bank.id, toAccountId: cash.id });

    expect((await txs.list()).length).toBe(1);
    const balances = Object.fromEntries((await accounts.listWithBalances()).map((a) => [a.id, a.balance]));
    expect(balances[bank.id]).toBe(800000);
    expect(balances[cash.id]).toBe(250000);

    const after = await netWorth(await accounts.list(), await txs.list());
    expect(after).toBe(before);
    expect(monthlySummary(await txs.list(), '2026-12')).toEqual({ income: 0, expense: 0, savings: 0 });
  });

  it('kredi kartı harcaması ve borç ödemesi harcamayı iki kez saymaz', async () => {
    const { bank, card } = await seedAccounts();
    await txs.create({ type: 'expense', amount: 80000, date: '2026-12-05', accountId: card.id, categoryId: 'exp-restoran' });
    await txs.create({ type: 'transfer', amount: 80000, date: '2026-12-10', accountId: bank.id, toAccountId: card.id });

    const [c] = (await accounts.listWithBalances()).filter((a) => a.id === card.id);
    expect(c.balance).toBe(0);
    expect(monthlySummary(await txs.list(), '2026-12').expense).toBe(80000);
  });

  it('tarih aralığı ve tür filtresi çalışır', async () => {
    const { cash, card } = await seedAccounts();
    await txs.create({ type: 'expense', amount: 1000, date: '2026-12-03', accountId: cash.id, categoryId: 'exp-market' });
    await txs.create({ type: 'expense', amount: 2000, date: '2026-12-05', accountId: card.id, categoryId: 'exp-restoran' });

    const filtered = await txs.list({ from: '2026-12-04', type: 'expense' });
    expect(filtered.length).toBe(1);
    expect(filtered[0].accountId).toBe(card.id);
  });

  it('işlem güncellenince bakiye yeniden hesaplanır', async () => {
    const { cash } = await seedAccounts();
    const t = await txs.create({ type: 'expense', amount: 1000, date: '2026-12-03', accountId: cash.id, categoryId: 'exp-market' });
    await txs.update(t.id, { amount: 3000 });
    const [c] = (await accounts.listWithBalances()).filter((a) => a.id === cash.id);
    expect(c.balance).toBe(50000 - 3000);
  });
});

describe('işlem kuralları', () => {
  it('sıfır tutar ve yanlış kategori türü reddedilir', async () => {
    const { cash } = await seedAccounts();
    await expect(
      txs.create({ type: 'expense', amount: 0, date: '2026-12-03', accountId: cash.id }),
    ).rejects.toThrow(ValidationError);
    await expect(
      txs.create({ type: 'expense', amount: 100, date: '2026-12-03', accountId: cash.id, categoryId: 'inc-maas' }),
    ).rejects.toThrow(ValidationError);
  });

  it('transfere kategori atanamaz', async () => {
    const { bank, cash } = await seedAccounts();
    await expect(
      txs.create({ type: 'transfer', amount: 100, date: '2026-12-03', accountId: bank.id, toAccountId: cash.id, categoryId: 'exp-market' }),
    ).rejects.toThrow(ValidationError);
  });

  it('var olmayan hesapla işlem kaydedilmez', async () => {
    await expect(
      txs.create({ type: 'expense', amount: 100, date: '2026-12-03', accountId: 'yok' }),
    ).rejects.toThrow(ValidationError);
  });

  it('hata olursa transaction geri alınır', async () => {
    await expect(
      db.transaction(async () => {
        await accounts.create({ name: 'Geçici', type: 'cash', openingBalance: 0 });
        throw new Error('kasıtlı hata');
      }),
    ).rejects.toThrow('kasıtlı hata');
    expect((await accounts.list()).length).toBe(0);
  });
});

describe('kategoriler', () => {
  it('yeni kategori eklenir, aynı isim tekrar eklenmez', async () => {
    await categories.create({ name: 'Evcil hayvan', kind: 'expense' });
    await expect(categories.create({ name: 'evcil HAYVAN', kind: 'expense' })).rejects.toThrow(ValidationError);
  });

  it('kullanılan kategori silinemez', async () => {
    const { cash } = await seedAccounts();
    await txs.create({ type: 'expense', amount: 100, date: '2026-12-03', accountId: cash.id, categoryId: 'exp-market' });
    await expect(categories.delete('exp-market')).rejects.toThrow(ValidationError);
    await categories.delete('exp-diger');
    expect((await categories.list('expense')).some((c) => c.id === 'exp-diger')).toBe(false);
  });
});
