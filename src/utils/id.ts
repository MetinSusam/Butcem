/** Basit, çakışma olasılığı çok düşük benzersiz kimlik üretir. */
export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
