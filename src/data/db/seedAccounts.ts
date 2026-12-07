import type { SqlDb } from './types';

/**
 * Hiç hesap yoksa varsayılan "Nakit" hesabını ekler. Yalnızca uygulama açılışında
 * (DbProvider) çağrılır; testler bu adımı atlar, böylece testler boş veritabanıyla çalışır.
 */
export async function ensureDefaultAccount(db: SqlDb): Promise<void> {
  const rows = await db.all<{ n: number }>('SELECT COUNT(*) AS n FROM accounts');
  if (rows[0].n === 0) {
    await db.run(
      "INSERT INTO accounts (id, name, type, opening_balance) VALUES (?, ?, ?, ?)",
      ['acc-nakit', 'Nakit', 'cash', 0],
    );
  }
}
