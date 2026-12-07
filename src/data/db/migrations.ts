export interface Migration {
  version: number;
  up: string;
}

/**
 * Şema sürümleri. Yeni bir alan/tablo için MEVCUT migrasyonu değiştirmeyin;
 * yeni bir { version: N+1 } girişi ekleyin. Böylece kullanıcı verisi korunur.
 */
export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    up: `
      CREATE TABLE accounts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('cash','bank','savings','fx','investment','credit_card')),
        opening_balance INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('income','expense'))
      );
      CREATE UNIQUE INDEX idx_categories_name ON categories(name COLLATE NOCASE);

      CREATE TABLE transactions (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL CHECK (type IN ('income','expense','transfer')),
        amount INTEGER NOT NULL CHECK (amount > 0),
        date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
        account_id TEXT NOT NULL REFERENCES accounts(id),
        to_account_id TEXT REFERENCES accounts(id),
        category_id TEXT REFERENCES categories(id),
        description TEXT,
        note TEXT,
        recurrence TEXT NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none','weekly','monthly','yearly')),
        CHECK (
          (type = 'transfer' AND to_account_id IS NOT NULL AND to_account_id <> account_id AND category_id IS NULL)
          OR (type <> 'transfer' AND to_account_id IS NULL)
        )
      );
      CREATE INDEX idx_transactions_date ON transactions(date);
      CREATE INDEX idx_transactions_account ON transactions(account_id);
      CREATE INDEX idx_transactions_category ON transactions(category_id);
    `,
  },
];
