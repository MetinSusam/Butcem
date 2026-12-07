import { describe, it, expect } from 'vitest';
import { currentYearMonth, formatDateTR, parseDateTR, toIsoDate } from '../date';

describe('tarih yardımcıları', () => {
  it('yerel ay bilgisini YYYY-MM olarak verir', () => {
    expect(currentYearMonth(new Date(2026, 11, 7))).toBe('2026-12');
    expect(currentYearMonth(new Date(2026, 0, 31))).toBe('2026-01');
  });

  it('ISO tarihini YYYY-MM-DD olarak verir', () => {
    expect(toIsoDate(new Date(2026, 11, 5))).toBe('2026-12-05');
  });

  it('ISO tarihini Türkçe gösterime çevirir', () => {
    expect(formatDateTR('2026-12-05')).toBe('05.12.2026');
  });

  it('GG.AA.YYYY girdisini ISO tarihe çevirir', () => {
    expect(parseDateTR('05.12.2026')).toBe('2026-12-05');
    expect(parseDateTR('5.1.2026')).toBe('2026-01-05');
    expect(parseDateTR(' 01.12.2026 ')).toBe('2026-12-01');
  });

  it('var olmayan veya hatalı tarihleri reddeder', () => {
    expect(parseDateTR('31.02.2026')).toBeNull();
    expect(parseDateTR('2026-12-05')).toBeNull();
    expect(parseDateTR('abc')).toBeNull();
    expect(parseDateTR('')).toBeNull();
  });
});
