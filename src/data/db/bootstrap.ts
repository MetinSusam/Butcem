import type { SqlDb } from './types';
import { migrate } from './migrate';
import { seedDefaultCategories } from './seed';

/** Uygulama açılırken çağrılır: şemayı günceller ve varsayılan kategorileri ekler. */
export async function prepareDatabase(db: SqlDb): Promise<void> {
  await migrate(db);
  await seedDefaultCategories(db);
}
