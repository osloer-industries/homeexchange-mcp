import { z } from 'zod';
import {
  idString,
  isJsonRecord,
  nestedRecord,
  readNumber,
  readString,
  type JsonRecord,
} from './record-access';

type ExchangeRecord = JsonRecord;

export const listMyExchangesArgsSchema = z.object({
  filter: z.enum(['upcoming', 'ongoing', 'past']).default('upcoming'),
  limit: z.number().int().positive().max(50).default(20),
  offset: z.number().int().nonnegative().default(0),
  verbose: z.boolean().optional(),
});

export type CompactExchange = {
  conversation_id: string | null;
  end_date: string | null;
  exchange_type: string | null;
  guest_home_id: string | null;
  guestpoint_total: number | null;
  host_home_id: string | null;
  id: string;
  nights: number | null;
  partner_user_id: string | null;
  start_date: string | null;
  status: string | null;
  status_code: number | null;
};

function readStringFromKeys(record: ExchangeRecord | undefined, keys: readonly string[]): string | null {
  if (!record) return null;
  for (const key of keys) {
    const value = readString(record, key);
    if (value !== null) return value;
  }
  return null;
}

function homeIdFromExchange(raw: ExchangeRecord, role: 'guest' | 'host'): string | null {
  const direct =
    idString(raw[`${role}_home_id`])
    ?? idString(raw[`${role}HomeId`])
    ?? idString(raw[`${role}_home`]);
  if (direct) return direct;

  const home = nestedRecord(raw, `${role}_home`) ?? nestedRecord(raw, `${role}Home`);
  if (home) return idString(home['id']);

  return homeIdFromHomesArray(raw['homes'], role);
}

function homeIdFromHomesArray(homes: unknown, role: 'guest' | 'host'): string | null {
  if (!Array.isArray(homes)) return null;
  for (const entry of homes) {
    if (!isJsonRecord(entry)) continue;
    const homeRole = readString(entry, 'role') ?? readString(entry, 'type');
    if (!homeRole?.toLowerCase().includes(role)) continue;
    const nestedHome = nestedRecord(entry, 'home') ?? entry;
    const found = idString(nestedHome['id']);
    if (found) return found;
  }
  return null;
}

function partnerUserId(raw: ExchangeRecord): string | null {
  const direct = idString(raw['partner_user_id']) ?? idString(raw['partner_id']);
  if (direct) return direct;

  const partner = nestedRecord(raw, 'partner') ?? nestedRecord(raw, 'user');
  if (partner) return idString(partner['id']);

  const users = raw['users'];
  if (Array.isArray(users)) {
    for (const entry of users) {
      if (isJsonRecord(entry) && idString(entry['id'])) return idString(entry['id']);
    }
  }
  return null;
}

function exchangeDates(raw: ExchangeRecord): { end: string | null; start: string | null } {
  const period = nestedRecord(raw, 'period') ?? nestedRecord(raw, 'dates');
  const start =
    readString(raw, 'start_date')
    ?? readString(raw, 'startDate')
    ?? readStringFromKeys(period, ['start', 'start_date', 'arrival', 'checkin']);
  const end =
    readString(raw, 'end_date')
    ?? readString(raw, 'endDate')
    ?? readStringFromKeys(period, ['end', 'end_date', 'departure', 'checkout']);
  return { start, end };
}

function exchangeType(raw: ExchangeRecord): string | null {
  return (
    readString(raw, 'exchange_type')
    ?? readString(raw, 'type')
    ?? readString(raw, 'exchangeType')
    ?? readStringFromKeys(nestedRecord(raw, 'exchange'), ['type', 'exchange_type'])
  );
}

function exchangesFromPayload(payload: unknown): ExchangeRecord[] {
  if (Array.isArray(payload)) return payload.filter(isJsonRecord);
  if (!isJsonRecord(payload)) return [];

  const listKeys = ['exchanges', 'items', 'results', 'data'] as const;
  for (const key of listKeys) {
    const value = payload[key];
    if (Array.isArray(value)) return value.filter(isJsonRecord);
    if (isJsonRecord(value) && Array.isArray(value['exchanges'])) {
      return value['exchanges'].filter(isJsonRecord);
    }
  }
  return [];
}

export function compactExchange(raw: ExchangeRecord): CompactExchange {
  const dates = exchangeDates(raw);
  const statusCode = readNumber(raw, 'status') ?? readNumber(raw, 'status_code');
  return {
    id: idString(raw['id']) ?? idString(raw['exchange_id']) ?? 'unknown',
    conversation_id: idString(raw['conversation_id']) ?? idString(raw['conversationId']),
    status: readString(raw, 'status_label') ?? readString(raw, 'state') ?? (statusCode !== null ? String(statusCode) : null),
    status_code: statusCode,
    exchange_type: exchangeType(raw),
    start_date: dates.start,
    end_date: dates.end,
    guest_home_id: homeIdFromExchange(raw, 'guest'),
    host_home_id: homeIdFromExchange(raw, 'host'),
    partner_user_id: partnerUserId(raw),
    nights: readNumber(raw, 'nights') ?? readNumber(raw, 'night_nb'),
    guestpoint_total: readNumber(raw, 'guestpoint_total') ?? readNumber(raw, 'gp_total'),
  };
}

export function normalizeMyExchangesResponse(payload: unknown, verbose: boolean): unknown {
  if (verbose) return payload;

  const exchanges = exchangesFromPayload(payload);
  const warnings: string[] = [];
  if (exchanges.length === 0 && payload !== null && payload !== undefined) {
    warnings.push('No exchange objects were found in the /v1/exchanges/user/me response.');
  }

  const meta = isJsonRecord(payload)
    ? {
      total_count: readNumber(payload, 'total_count') ?? readNumber(payload, 'totalCount'),
      offset: readNumber(payload, 'offset'),
      limit: readNumber(payload, 'limit'),
    }
    : {};

  return {
    exchanges: exchanges.map((exchange) => compactExchange(exchange)),
    ...meta,
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}