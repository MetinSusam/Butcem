import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { SqlDb } from './db/types';
import { openExpoDb } from './db/expoAdapter';
import { prepareDatabase } from './db/bootstrap';
import { ensureDefaultAccount } from './db/seedAccounts';
import { theme } from '../ui/theme';

const DbContext = createContext<SqlDb | null>(null);

/** Veritabanını açar, şemayı günceller, varsayılan hesabı ekler; hazır olana kadar yükleme gösterir. */
export function DbProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<SqlDb | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const database = await openExpoDb();
        await prepareDatabase(database);
        await ensureDefaultAccount(database);
        if (alive) setDb(database);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Bilinmeyen hata');
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>Veritabanı açılamadı: {error}</Text>
      </View>
    );
  }
  if (!db) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }
  return <DbContext.Provider value={db}>{children}</DbContext.Provider>;
}

export function useDb(): SqlDb {
  const db = useContext(DbContext);
  if (!db) throw new Error('useDb, DbProvider içinde kullanılmalıdır.');
  return db;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.bg, padding: 24 },
  error: { color: theme.negative, textAlign: 'center' },
});
