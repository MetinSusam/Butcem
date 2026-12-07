import { describe, it, expect } from 'vitest';
import { budgetLevel, budgetUsage } from '../budget';

const LIMIT = 1500000; // 15.000 TL (market örneği)

describe('budgetLevel', () => {
  it('eşiklerin altında ok döner', () => {
    expect(budgetLevel(0, LIMIT)).toBe('ok');
    expect(budgetLevel(1124999, LIMIT)).toBe('ok');
  });

  it('%75 eşiğinde uyarı verir', () => {
    expect(budgetLevel(1125000, LIMIT)).toBe('warn75');
  });

  it('%90 eşiğinde uyarı verir', () => {
    expect(budgetLevel(1350000, LIMIT)).toBe('warn90');
  });

  it('%100 ve üzerinde aşıldı döner', () => {
    expect(budgetLevel(1500000, LIMIT)).toBe('exceeded');
    expect(budgetLevel(1600000, LIMIT)).toBe('exceeded');
  });
});

describe('budgetUsage', () => {
  it('yüzde ve kalan tutarı hesaplar', () => {
    const usage = budgetUsage(750000, LIMIT);
    expect(usage.percent).toBe(50);
    expect(usage.remaining).toBe(750000);
    expect(usage.level).toBe('ok');
  });
});
