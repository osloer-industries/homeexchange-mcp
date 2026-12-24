export type HomeRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is HomeRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readString(record: HomeRecord, key: string): string | null {
  const value = record[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function readNumber(record: HomeRecord, key: string): number | null {
  const value = record[key];
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

export function readBoolean(record: HomeRecord, key: string): boolean | null {
  const value = record[key];
  return typeof value === 'boolean' ? value : null;
}

export function readNumberFromKeys(record: HomeRecord | undefined, keys: readonly string[]): number | null {
  if (!record) {
    return null;
  }
  for (const key of keys) {
    const value = readNumber(record, key);
    if (value !== null) {
      return value;
    }
  }
  return null;
}

export function readStringFromKeys(record: HomeRecord | undefined, keys: readonly string[]): string | null {
  if (!record) {
    return null;
  }
  for (const key of keys) {
    const value = readString(record, key);
    if (value !== null) {
      return value;
    }
  }
  return null;
}

export function nestedRecord(record: HomeRecord, key: string): HomeRecord | undefined {
  const value = record[key];
  return isRecord(value) ? value : undefined;
}

export function cityFromCommaSeparatedAddress(address: string | null): string | null {
  if (!address) {
    return null;
  }
  const parts = address.split(',').map((part) => part.trim()).filter((part) => part.length > 0);
  if (parts.length < 2) {
    return null;
  }
  return parts.at(-2) ?? null;
}

export function homeId(raw: HomeRecord): string {
  const id = raw['id'];
  if (typeof id === 'string' || typeof id === 'number') {
    return String(id);
  }
  return 'unknown';
}

export function listingUrl(id: string, existing?: string | null): string | null {
  if (existing?.startsWith('https://')) {
    return existing;
  }
  if (id === 'unknown') {
    return null;
  }
  return `https://www.homeexchange.com/en/home/${id}`;
}