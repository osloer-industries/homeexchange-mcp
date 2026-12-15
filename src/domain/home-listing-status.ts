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

export function describeCalendarStatus(code: unknown): { code: number | null; label: string } {
  if (typeof code !== 'number' || !Number.isFinite(code)) {
    return { code: null, label: 'unknown' };
  }
  return { code, label: CALENDAR_STATUS_LABELS[code] ?? 'unknown' };
}

export const HOME_STATUS_LABEL_DOCUMENTATION = { ...HOME_STATUS_LABELS };
export const CALENDAR_STATUS_LABEL_DOCUMENTATION = { ...CALENDAR_STATUS_LABELS };