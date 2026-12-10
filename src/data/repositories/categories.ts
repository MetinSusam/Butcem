import type { SqlDb } from '../db/types';
import { ValidationError } from '../../domain';
import { newId } from '../../utils/id';

export type CategoryKind = 'income' | 'expense';

export interface CategoryRecord {
  id: string;
  name: string;
  kind: CategoryKind;
}

export class CategoryRepository {
  constructor(private readonly db: SqlDb) {}

  async list(kind?: CategoryKind): Promise<CategoryRecord[]> {
    const rows = kind
      ? await this.db.all<CategoryRecord>('SELECT id, name, kind FROM categories WHERE kind = ? ORDER BY name', [kind])
      : await this.db.all<CategoryRecord>('SELECT id, name, kind FROM categories ORDER BY kind, name');
    return rows;
  }

  async create(input: { name: string; kind: CategoryKind }): Promise<CategoryRecord> {
    const name = input.name.trim();
    if (!name) throw new ValidationError('Kategori adı boş olamaz.');
    const existing = await this.db.all<{ id: string }>(
      'SELECT id FROM categories WHERE name = ? COLLATE NOCASE',
      [name],
    );
    if (existing.length > 0) throw new ValidationError('Bu isimde bir kategori zaten var.');

    const record: CategoryRecord = { id: newId(), name, kind: input.kind };
    await this.db.run('INSERT INTO categories (id, name, kind) VALUES (?, ?, ?)', [record.id, record.name, record.kind]);
    return record;
  }

  /** Kullanılan kategori silinmez, geçmiş raporlar bozulmasın diye. */
  async delete(id: string): Promise<void> {
    const rows = await this.db.all<{ n: number }>(
      'SELECT COUNT(*) AS n FROM transactions WHERE category_id = ?',
      [id],
    );
    if (rows[0].n > 0) throw new ValidationError('Bu kategori işlemlerde kullanıldığı için silinemez.');
    await this.db.run('DELETE FROM budgets WHERE category_id = ?', [id]);
    await this.db.run('DELETE FROM categories WHERE id = ?', [id]);
  }
}
