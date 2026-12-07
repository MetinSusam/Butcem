import { describe, it, expect } from 'vitest';
import { parseTL, formatTL, percentOf } from '../money';

describe('parseTL', () => {
  it('Türkçe biçimli metni kuruşa çevirir', () => {
    expect(parseTL('1.234,56')).toBe(123456);
    expect(parseTL('15.000')).toBe(1500000);
    expect(parseTL('12,5')).toBe(1250);
    expect(parseTL('0,05')).toBe(5);
  });

  it('₺ ve TL işaretlerini yok sayar', () => {
    expect(parseTL('1.000,00 ₺')).toBe(100000);
    expect(parseTL('250 TL')).toBe(25000);
  });

  it('negatif tutarları destekler', () => {
    expect(parseTL('-1.500,00')).toBe(-150000);
  });

  it('geçersiz girdide null döner', () => {
    expect(parseTL('abc')).toBeNull();
    expect(parseTL('')).toBeNull();
    expect(parseTL('1,234,56')).toBeNull();
  });
});

describe('formatTL', () => {
  it('binlik ayırıcı ve ondalık virgül kullanır', () => {
    expect(formatTL(123456)).toBe('1.234,56 ₺');
    expect(formatTL(0)).toBe('0,00 ₺');
    expect(formatTL(5)).toBe('0,05 ₺');
    expect(formatTL(1500000000)).toBe('15.000.000,00 ₺');
  });

  it('negatif tutarları gösterir', () => {
    expect(formatTL(-150000)).toBe('-1.500,00 ₺');
  });

  it('parseTL ile gidiş-dönüş tutarlıdır', () => {
    for (const v of ['1.234,56', '0,99', '999.999,99']) {
      expect(formatTL(parseTL(v)!)).toBe(`${v} ₺`);
    }
  });
});

describe('percentOf', () => {
  it('oranı yüzde olarak hesaplar', () => {
    expect(percentOf(7500, 10000)).toBe(75);
  });

  it('paydası sıfırsa 0 döner', () => {
    expect(percentOf(100, 0)).toBe(0);
  });
});
