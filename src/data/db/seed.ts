import type { SqlDb } from './types';

export const DEFAULT_INCOME_CATEGORIES: Array<[string, string]> = [
  ['inc-maas', 'Maaş'],
  ['inc-kira-geliri', 'Kira geliri'],
  ['inc-ek-gelir', 'Ek gelir'],
  ['inc-serbest-calisma', 'Serbest çalışma'],
  ['inc-yatirim-getirisi', 'Yatırım getirisi'],
  ['inc-faiz-temettu', 'Faiz / Temettü'],
  ['inc-diger', 'Diğer gelir'],
];

export const DEFAULT_EXPENSE_CATEGORIES: Array<[string, string]> = [
  ['exp-market', 'Market'],
  ['exp-konut-kira', 'Konut / Kira'],
  ['exp-elektrik', 'Elektrik'],
  ['exp-su', 'Su'],
  ['exp-dogalgaz', 'Doğalgaz'],
  ['exp-internet-telefon', 'İnternet / Telefon'],
  ['exp-ulasim', 'Ulaşım'],
  ['exp-arac', 'Araç'],
  ['exp-akaryakit', 'Akaryakıt'],
  ['exp-saglik', 'Sağlık'],
  ['exp-egitim', 'Eğitim'],
  ['exp-cocuk-aile', 'Çocuk / Aile'],
  ['exp-restoran', 'Restoran'],
  ['exp-alisveris', 'Alışveriş'],
  ['exp-giyim', 'Giyim'],
  ['exp-tatil-seyahat', 'Tatil / Seyahat'],
  ['exp-sigorta', 'Sigorta'],
  ['exp-vergi', 'Vergi'],
  ['exp-kredi-taksit', 'Kredi / Taksit'],
  ['exp-diger', 'Diğer'],
];

/** Varsayılan kategorileri ekler. Zaten varsa atlar, bu yüzden her açılışta güvenle çalışır. */
export async function seedDefaultCategories(db: SqlDb): Promise<void> {
  for (const [id, name] of DEFAULT_INCOME_CATEGORIES) {
    await db.run('INSERT OR IGNORE INTO categories (id, name, kind) VALUES (?, ?, ?)', [id, name, 'income']);
  }
  for (const [id, name] of DEFAULT_EXPENSE_CATEGORIES) {
    await db.run('INSERT OR IGNORE INTO categories (id, name, kind) VALUES (?, ?, ?)', [id, name, 'expense']);
  }
}
