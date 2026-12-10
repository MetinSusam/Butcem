import { describe, it, expect, beforeEach } from 'vitest';
import type { SqlDb } from '../db/types';
import { createMemoryDb } from './memoryDb';
import { prepareDatabase } from '../db/bootstrap';
import { BudgetRepository } from '../repositories/budgets';
import { CategoryRepository } from '../repositories/categories';
import { ValidationError } from '../../domain';

let db: SqlDb;
let budgets: BudgetRepository;

beforeEach(async () => {
  db = await createMemoryDb();
  await prepareDatabase(db);
  budgets = new BudgetRepository(db);
});

describe('aylık bütçe', () => {
  it('bütçe eklenir ve aynı kategoride güncellenir', async () => {
    await budgets.set('2026-12', 'exp-market', 1500000);
    await budgets.set('2026-12', 'exp-market', 2000000);
    const list = await budgets.listForMonth('2026-12');
    expect(list).toEqual([{ categoryId: 'exp-market', name: 'Market', limit: 2000000 }]);
  });

  it('gelir kategorisine bütçe tanımlanamaz', async () => {
    await expect(budgets.set('2026-12', 'inc-maas', 1000)).rejects.toThrow(ValidationError);
  });

  it('sıfır veya negatif bütçe reddedilir', async () => {
    await expect(budgets.set('2026-12', 'exp-market', 0)).rejects.toThrow(ValidationError);
    await expect(budgets.set('2026-12', 'exp-market', -5)).rejects.toThrow(ValidationError);
  });

  it('bütçe aylara göre ayrıdır', async () => {
    await budgets.set('2026-12', 'exp-market', 1500000);
    expect(await budgets.listForMonth('2027-01')).toEqual([]);
  });

  it('önceki aydan kopyalama mevcut bütçeyi değiştirmez', async () => {
    await budgets.set('2026-11', 'exp-market', 1500000);
    await budgets.set('2026-11', 'exp-ulasim', 500000);
    await budgets.set('2026-12', 'exp-market', 1800000);

    const added = await budgets.copyFrom('2026-11', '2026-12');
    expect(added).toBe(1);

    const dec = await budgets.listForMonth('2026-12');
    expect(dec.find((b) => b.categoryId === 'exp-market')!.limit).toBe(1800000);
    expect(dec.find((b) => b.categoryId === 'exp-ulasim')!.limit).toBe(500000);
    expect(await budgets.copyFrom('2026-11', '2026-12')).toBe(0);
  });

  it('bütçe silinebilir', async () => {
    await budgets.set('2026-12', 'exp-market', 1500000);
    await budgets.remove('2026-12', 'exp-market');
    expect(await budgets.listForMonth('2026-12')).toEqual([]);
  });

  it('kategori silinince bütçeleri de silinir', async () => {
    await budgets.set('2026-12', 'exp-diger', 100000);
    await new CategoryRepository(db).delete('exp-diger');
    expect(await budgets.listForMonth('2026-12')).toEqual([]);
  });
});
