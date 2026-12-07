// Bu dosya yalnızca uygulamada (Expo) kullanılır; Node testlerinde import edilmez.
import * as SQLite from 'expo-sqlite';
import type { SqlDb, SqlValue } from './types';

export async function openExpoDb(name = 'butcem.db'): Promise<SqlDb> {
  const raw = await SQLite.openDatabaseAsync(name);
  await raw.execAsync('PRAGMA foreign_keys = ON;');

  return {
    exec: async (sql: string) => {
      await raw.execAsync(sql);
    },
    run: async (sql: string, params: SqlValue[] = []) => {
      await raw.runAsync(sql, params);
    },
    all: <T>(sql: string, params: SqlValue[] = []) => raw.getAllAsync<T>(sql, params),
    transaction: async <T>(work: () => Promise<T>) => {
      await raw.execAsync('BEGIN');
      try {
        const result = await work();
        await raw.execAsync('COMMIT');
        return result;
      } catch (error) {
        await raw.execAsync('ROLLBACK');
        throw error;
      }
    },
  };
}
