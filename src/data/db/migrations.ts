export interface Migration {
  version: number;
  up: string;
}

/**
 * Şema sürümleri. Mevcut bir migrasyon değiştirilmez; yeni değişiklik
 * yeni bir { version: N+1 } girişi olarak eklenir, böylece kullanıcı verisi korunur.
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
  {
    version: 2,
    up: `
      CREATE TABLE credit_cards (
        account_id TEXT PRIMARY KEY REFERENCES accounts(id),
        bank_name TEXT NOT NULL DEFAULT '',
        card_limit INTEGER NOT NULL CHECK (card_limit >= 0),
        statement_day INTEGER NOT NULL CHECK (statement_day BETWEEN 1 AND 31),
        due_day INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 31)
      );

      CREATE TABLE debts (
        id TEXT PRIMARY KEY,
        direction TEXT NOT NULL CHECK (direction IN ('payable','receivable')),
        person TEXT NOT NULL,
        principal INTEGER NOT NULL CHECK (principal > 0),
        due_date TEXT CHECK (due_date IS NULL OR due_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
        note TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE debt_payments (
        id TEXT PRIMARY KEY,
        debt_id TEXT NOT NULL REFERENCES debts(id),
        account_id TEXT NOT NULL REFERENCES accounts(id),
        amount INTEGER NOT NULL CHECK (amount > 0),
        date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
      );
      CREATE INDEX idx_debt_payments_debt ON debt_payments(debt_id);
      CREATE INDEX idx_debt_payments_account ON debt_payments(account_id);
    `,
  },
  {
    version: 3,
    up: `
      ALTER TABLE transactions ADD COLUMN installment_group TEXT;
      ALTER TABLE transactions ADD COLUMN installment_no INTEGER;
      ALTER TABLE transactions ADD COLUMN installment_count INTEGER;
      ALTER TABLE transactions ADD COLUMN installment_title TEXT;
      CREATE INDEX idx_transactions_installment ON transactions(installment_group);
    `,
  },
  {
    version: 4,
    up: `
      CREATE TABLE budgets (
        id TEXT PRIMARY KEY,
        year_month TEXT NOT NULL CHECK (year_month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
        category_id TEXT NOT NULL REFERENCES categories(id),
        amount_limit INTEGER NOT NULL CHECK (amount_limit > 0),
        UNIQUE (year_month, category_id)
      );
    `,
  },
];
