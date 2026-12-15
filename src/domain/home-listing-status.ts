/**
 * HomeExchange listing status codes observed on `/v1/homes/me`.
 * The private API does not document these; labels are best-effort for agent-facing summaries.
 */
const HOME_STATUS_LABELS: Readonly<Record<number, string>> = {
  [-5]: 'incomplete',
  0: 'draft',
  1: 'pending_review',
  5: 'published',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const CALENDAR_STATUS_LABELS: Readonly<Record<number, string>> = {
  0: 'not_configured',
  1: 'configured',
  2: 'synced',
};

export function describeHomeStatus(code: unknown): { code: number | null; label: string } {
  if (typeof code !== 'number' || !Number.isFinite(code)) {
    return { code: null, label: 'unknown' };
  }
  return { code, label: HOME_STATUS_LABELS[code] ?? 'unknown' };
}

function readFiniteNumber(value: unknown): number | null {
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

export function calendarStatusCode(value: unknown): number | null {
  const direct = readFiniteNumber(value);
  if (direct !== null) {
    return direct;
  }
  if (isRecord(value)) {
    for (const key of ['status', 'id', 'code', 'state', 'value', 'type']) {
      const candidate = readFiniteNumber(value[key]);
      if (candidate !== null) {
        return candidate;
      }
    }
  }
  return null;
}

export function describeCalendarStatus(value: unknown): { code: number | null; label: string } {
  const code = calendarStatusCode(value);
  if (code !== null) {
    return { code, label: CALENDAR_STATUS_LABELS[code] ?? 'unknown' };
  }
  if (isRecord(value)) {
    for (const key of ['label', 'name']) {
      const apiLabel = value[key];
      if (typeof apiLabel === 'string' && apiLabel.length > 0) {
        return { code: null, label: apiLabel };
      }
    }
  }
  return { code: null, label: 'unknown' };
}

export const HOME_STATUS_LABEL_DOCUMENTATION = { ...HOME_STATUS_LABELS };
export const CALENDAR_STATUS_LABEL_DOCUMENTATION = { ...CALENDAR_STATUS_LABELS };