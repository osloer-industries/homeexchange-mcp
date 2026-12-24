export function clampLimit(limit: number | undefined, fallback: number, max: number): number {
  return Math.min(Math.max(limit ?? fallback, 1), max);
}

export function clampPage(page: number | undefined): number {
  return Math.max(page ?? 1, 1);
}