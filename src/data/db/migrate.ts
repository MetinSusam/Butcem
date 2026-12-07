import type { SqlDb } from './types';
import { MIGRATIONS, type Migration } from './migrations';

/**
 * Bekleyen migrasyonları sırayla uygular. Her migrasyon kendi transaction'ında
 * çalışır; yarıda kalan bir migrasyon veriyi bozmaz. Uygulanan son sürümü döner.
 */
export async function migrate(db: SqlDb, migrations: Migration[] = MIGRATIONS): Promise<number> {
  const rows = await db.all<{ user_version: number }>('PRAGMA user_version');
  const current = rows[0]?.user_version ?? 0;
  let applied = current;

  const ordered = [...migrations].sort((a, b) => a.version - b.version);
  for (const m of ordered) {
    if (m.version <= current) continue;
    await db.transaction(async () => {
      await db.exec(m.up);
      await db.exec(`PRAGMA user_version = ${Math.trunc(m.version)};`);
    });
    applied = m.version;
  }
  return applied;
}
