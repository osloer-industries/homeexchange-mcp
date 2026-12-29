import { z } from 'zod';
import { isJsonRecord, readString, type JsonRecord } from './record-access';
import { api } from './tool-common';

export const getHomeCalendarsArgsSchema = z.object({
  home_ids: z.array(z.string().regex(/^\d+$/)).min(1).max(20),
  verbose: z.boolean().optional(),
});

type CalendarRecord = JsonRecord;

function calendarDays(raw: unknown): CalendarRecord[] {
  if (Array.isArray(raw)) return raw.filter(isJsonRecord);
  if (!isJsonRecord(raw)) return [];

  for (const key of ['calendar', 'days', 'dates', 'availability', 'entries', 'items']) {
    const value = raw[key];
    if (Array.isArray(value)) return value.filter(isJsonRecord);
  }
  return [];
}

function daySummary(day: CalendarRecord): { date: string; status: string | null } | null {
  const date =
    readString(day, 'date')
    ?? readString(day, 'day')
    ?? readString(day, 'start');
  if (!date) return null;
  return {
    date,
    status: readString(day, 'status') ?? readString(day, 'type') ?? readString(day, 'availability'),
  };
}

export type CompactHomeCalendar = {
  day_count: number;
  days: Array<{ date: string; status: string | null }>;
  home_id: string;
};

export function compactHomeCalendar(homeId: string, payload: unknown): CompactHomeCalendar {
  const days = calendarDays(payload)
    .map((day) => daySummary(day))
    .filter((day): day is { date: string; status: string | null } => day !== null);

  return {
    home_id: homeId,
    day_count: days.length,
    days,
  };
}

function addCalendarListToMap(list: unknown, byId: Map<string, unknown>): void {
  if (!Array.isArray(list)) return;
  for (const entry of list) {
    if (!isJsonRecord(entry)) continue;
    const homeId = entry['home_id'] ?? entry['homeId'] ?? entry['id'];
    if (typeof homeId === 'string' || typeof homeId === 'number') {
      byId.set(String(homeId), entry);
    }
  }
}

function addNumericKeyedCalendars(payload: CalendarRecord, byId: Map<string, unknown>): void {
  for (const [key, value] of Object.entries(payload)) {
    if (/^\d+$/.test(key)) {
      byId.set(key, value);
    }
  }
}

function calendarsMapFromBatchPayload(payload: unknown): Map<string, unknown> | null {
  if (!isJsonRecord(payload)) return null;

  const byId = new Map<string, unknown>();
  for (const key of ['calendars', 'homes', 'items', 'results'] as const) {
    addCalendarListToMap(payload[key], byId);
    if (byId.size > 0) return byId;
  }

  addNumericKeyedCalendars(payload, byId);
  return byId.size > 0 ? byId : null;
}

async function fetchBatchCalendars(homeIds: readonly string[]): Promise<unknown> {
  return api.get('/v1/homes/calendars', { homeIds: homeIds.join(',') });
}

async function fetchSingleCalendar(homeId: string): Promise<unknown> {
  return api.get(`/v1/homes/${homeId}/calendar`);
}

export async function fetchHomeCalendars(homeIds: readonly string[]): Promise<Record<string, unknown>> {
  try {
    const batch = await fetchBatchCalendars(homeIds);
    const mapped = calendarsMapFromBatchPayload(batch);
    if (mapped) {
      const calendars: Record<string, unknown> = {};
      for (const homeId of homeIds) {
        calendars[homeId] = mapped.get(homeId) ?? { error: 'Calendar not present in batch response.' };
      }
      return calendars;
    }
    if (homeIds.length === 1) {
      const onlyId = homeIds[0];
      if (onlyId) return { [onlyId]: batch };
    }
  } catch {
    // Fall back to per-home calendar calls below.
  }

  const pairs = await Promise.all(
    homeIds.map(async (homeId) => {
      try {
        return [homeId, await fetchSingleCalendar(homeId)] as const;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return [homeId, { error: message }] as const;
      }
    }),
  );

  const calendars: Record<string, unknown> = {};
  for (const [homeId, calendar] of pairs) {
    calendars[homeId] = calendar;
  }
  return calendars;
}

export function normalizeHomeCalendarsResponse(
  calendars: Record<string, unknown>,
  verbose: boolean,
): unknown {
  if (verbose) return { calendars };

  const compact: Record<string, CompactHomeCalendar | { error: string }> = {};
  for (const [homeId, payload] of Object.entries(calendars)) {
    if (isJsonRecord(payload) && typeof payload['error'] === 'string') {
      compact[homeId] = { error: payload['error'] };
      continue;
    }
    compact[homeId] = compactHomeCalendar(homeId, payload);
  }

  return { calendars: compact };
}