export type SqlValue = string | number | null;

/**
 * Veritabanı soyutlaması. Uygulamada expo-sqlite, testlerde sql.js ile gerçekleştirilir.
 * Repository'ler yalnızca bu arayüzü kullanır; böylece Node'da test edilebilirler.
 */
export interface SqlDb {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlValue[]): Promise<void>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  /** Çalışma başarılıysa commit eder, hata olursa geri alır. İç içe kullanmayın. */
  transaction<T>(work: () => Promise<T>): Promise<T>;
}
