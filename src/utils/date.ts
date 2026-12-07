const pad = (n: number) => String(n).padStart(2, '0');

/** Verilen tarihin yerel "YYYY-MM" biçimini döner. */
export function currentYearMonth(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

/** Yerel tarihi "YYYY-MM-DD" biçimine çevirir. */
export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "2026-12-05" -> "05.12.2026" */
export function formatDateTR(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${day}.${month}.${year}`;
}

/** Kullanıcının girdiği "GG.AA.YYYY" metnini "YYYY-MM-DD" yapar. Geçersiz tarihte null döner. */
export function parseDateTR(input: string): string | null {
  const match = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(input.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return toIsoDate(date);
}
