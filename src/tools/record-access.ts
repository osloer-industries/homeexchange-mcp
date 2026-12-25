export type JsonRecord = Record<string, unknown>;

export function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readString(record: JsonRecord, key: string): string | null {
  const value = record[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function readBoolean(record: JsonRecord, key: string): boolean | null {
  const value = record[key];
  return typeof value === 'boolean' ? value : null;
}

export function readNumber(record: JsonRecord, key: string): number | null {
  const value = record[key];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function readNumberFromKeys(record: JsonRecord | undefined, keys: readonly string[]): number | null {
  if (!record) return null;
  for (const key of keys) {
    const value = readNumber(record, key);
    if (value !== null) return value;
  }
  return null;
}

export function readStringFromKeys(record: JsonRecord | undefined, keys: readonly string[]): string | null {
  if (!record) return null;
  for (const key of keys) {
    const value = readString(record, key);
    if (value !== null) return value;
  }
  return null;
}

export function nestedRecord(record: JsonRecord, key: string): JsonRecord | undefined {
  const value = record[key];
  return isJsonRecord(value) ? value : undefined;
}

export function idString(value: unknown): string | null {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return null;
}

export function homeIdFromRecord(record: JsonRecord): string {
  return (
    idString(record['homeId'])
    ?? idString(record['home_id'])
    ?? idString(record['id'])
    ?? 'unknown'
  );
}