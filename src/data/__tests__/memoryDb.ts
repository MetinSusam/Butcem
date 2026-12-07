import initSqlJs from 'sql.js';
import type { SqlDb, SqlValue } from '../db/types';

/** Testler için gerçek SQLite motoru (sql.js, bellek içi). */
export async function createMemoryDb(): Promise<SqlDb> {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  db.exec('PRAGMA foreign_keys = ON;');

  return {
    async exec(sql: string) {
      db.exec(sql);
    },
    async run(sql: string, params: SqlValue[] = []) {
      db.run(sql, params);
    },
    async all<T>(sql: string, params: SqlValue[] = []) {
      const stmt = db.prepare(sql);
      try {
        stmt.bind(params);
        const rows: T[] = [];
        while (stmt.step()) rows.push(stmt.getAsObject() as T);
        return rows;
      } finally {
        stmt.free();
      }
    },
    async transaction<T>(work: () => Promise<T>) {
      db.exec('BEGIN;');
      try {
        const result = await work();
        db.exec('COMMIT;');
        return result;
      } catch (error) {
        db.exec('ROLLBACK;');
        throw error;
      }
    },
  };
}
