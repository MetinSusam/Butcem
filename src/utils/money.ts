/**
 * Tutarlar kuruş cinsinden tam sayı (integer) olarak tutulur.
 * 1 TL = 100 kuruş. Kayan nokta hatalarından kaçınmak için hesaplarda
 * yalnızca tam sayı kullanılır.
 */
export type Kurus = number;

const TL_REGEX = /^-?\d{1,3}(\.\d{3})*(,\d{1,2})?$|^-?\d+(,\d{1,2})?$/;

/** "1.234,5" veya "1234,50" gibi Türkçe biçimli metni kuruşa çevirir. Geçersizse null döner. */
export function parseTL(input: string): Kurus | null {
  const trimmed = input.trim().replace(/\s|₺|TL/gi, '');
  if (!TL_REGEX.test(trimmed)) return null;

  const negative = trimmed.startsWith('-');
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [wholePart, fractionPart = ''] = unsigned.split(',');
  const whole = wholePart.replace(/\./g, '');
  const fraction = (fractionPart + '00').slice(0, 2);

  const kurus = Number(whole) * 100 + Number(fraction);
  return negative ? -kurus : kurus;
}

/** Kuruş tutarını "1.234,56 ₺" biçiminde gösterir. Intl kullanılmaz (Android Hermes uyumluluğu için). */
export function formatTL(kurus: Kurus): string {
  const negative = kurus < 0;
  const absolute = Math.abs(Math.round(kurus));
  const whole = Math.floor(absolute / 100);
  const fraction = String(absolute % 100).padStart(2, '0');
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${negative ? '-' : ''}${grouped},${fraction} ₺`;
}

/** Yüzde değerini hesaplar. Paydası 0 veya negatifse 0 döner. */
export function percentOf(part: Kurus, total: Kurus): number {
  if (total <= 0) return 0;
  return (part / total) * 100;
}
