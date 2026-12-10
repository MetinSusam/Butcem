import { describe, it, expect } from 'vitest';
import { installmentDate, monthlySchedule, splitInstallments, summarizePlans, type InstallmentRow } from '../installments';

describe('splitInstallments', () => {
  it('bölünmeyen kuruşları son taksite ekler, toplam korunur', () => {
    expect(splitInstallments(1000, 3)).toEqual([333, 333, 334]);
    expect(splitInstallments(1000, 3).reduce((a, b) => a + b, 0)).toBe(1000);
  });

  it('tam bölünen tutarda tüm taksitler eşittir', () => {
    expect(splitInstallments(120000, 12).every((x) => x === 10000)).toBe(true);
  });

  it('geçersiz girdide hata fırlatır', () => {
    expect(() => splitInstallments(0, 3)).toThrow();
    expect(() => splitInstallments(100, 0)).toThrow();
  });
});

describe('installmentDate', () => {
  it('her taksit bir ay sonrasına düşer', () => {
    expect(installmentDate('2026-12-05', 0)).toBe('2026-12-05');
    expect(installmentDate('2026-12-05', 2)).toBe('2027-02-05');
  });

  it('ay sonu taşmasında ayın son gününe sabitlenir', () => {
    expect(installmentDate('2027-01-31', 1)).toBe('2027-02-28');
  });
});

describe('summarizePlans ve monthlySchedule', () => {
  const rows: InstallmentRow[] = [
    { group: 'g1', num: 1, count: 3, title: 'Eğitim', accountId: 'a', amount: 100, date: '2026-11-05' },
    { group: 'g1', num: 2, count: 3, title: 'Eğitim', accountId: 'a', amount: 100, date: '2026-12-05' },
    { group: 'g1', num: 3, count: 3, title: 'Eğitim', accountId: 'a', amount: 100, date: '2027-01-05' },
  ];

  it('geçen ve kalan taksitleri ayırır', () => {
    const [plan] = summarizePlans(rows, '2026-12-07');
    expect(plan).toMatchObject({
      title: 'Eğitim',
      count: 3,
      total: 300,
      monthlyAmount: 100,
      paidCount: 2,
      remainingAmount: 100,
      nextDate: '2027-01-05',
    });
  });

  it('aylık takvimi bu aydan başlatır', () => {
    const schedule = monthlySchedule(rows, '2026-12', 3);
    expect(schedule).toEqual([
      { yearMonth: '2026-12', label: 'Ara 26', amount: 100 },
      { yearMonth: '2027-01', label: 'Oca 27', amount: 100 },
      { yearMonth: '2027-02', label: 'Şub 27', amount: 0 },
    ]);
  });
});
