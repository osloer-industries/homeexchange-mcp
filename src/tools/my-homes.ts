import { z } from 'zod';
import {
  CALENDAR_STATUS_LABEL_DOCUMENTATION,
  calendarStatusCode,
  describeCalendarStatus,
  describeHomeStatus,
  HOME_STATUS_LABEL_DOCUMENTATION,
} from '../domain/home-listing-status';
import {
  cityFromCommaSeparatedAddress,
  homeId,
  isRecord,
  listingUrl,
  nestedRecord,
  readNumber,
  readNumberFromKeys,
  readString,
  readStringFromKeys,
  type HomeRecord,
} from './listing-record';

export type { HomeRecord };

const homesResponseSchema = z.union([
  z.array(z.record(z.string(), z.unknown())),
  z.object({ homes: z.array(z.record(z.string(), z.unknown())).optional() }).catchall(z.unknown()),
]);

export type CompactHomeListing = {
  address: string | null;
  bedrooms: number | null;
  calendar_status: ReturnType<typeof describeCalendarStatus>;
  calendar_updated_at: string | null;
  capacity: number | null;
  city: string | null;
  country: string | null;
  guestpoints_per_night: number | null;
  id: string;
  min_nights: number | null;
  status: ReturnType<typeof describeHomeStatus>;
  title: string | null;
  url: string | null;
};

function homeCity(raw: HomeRecord, detail?: HomeRecord, location?: HomeRecord): string | null {
  const translatedAdmins = nestedRecord(raw, 'translated_admins');
  return (
    readString(raw, 'city')
    ?? readStringFromKeys(detail, ['city', 'locality', 'town'])
    ?? readStringFromKeys(location, ['city', 'locality', 'town', 'admin3'])
  ) ?? readStringFromKeys(translatedAdmins, ['admin3', 'city', 'locality'])
    ?? cityFromCommaSeparatedAddress(readString(raw, 'address'));
}

function homeBedrooms(raw: HomeRecord, detail?: HomeRecord): number | null {
  return readNumberFromKeys(raw, ['bedrooms', 'bedroom_nb', 'bedrooms_nb'])
    ?? readNumberFromKeys(detail, ['bedroom_nb', 'bedrooms_nb', 'bedrooms']);
}

function homesFromPayload(payload: unknown): HomeRecord[] {
  if (Array.isArray(payload)) {
    return payload.filter(isRecord);
  }
  if (isRecord(payload) && Array.isArray(payload['homes'])) {
    return payload['homes'].filter(isRecord);
  }
  return [];
}

function guestpointsPerNight(raw: HomeRecord): number | null {
  return readNumber(raw, 'guestpoints_per_night') ?? readNumber(raw, 'guestpoint');
}

function calendarUpdatedAt(raw: HomeRecord): string | null {
  const calendarStatus = raw['calendar_status'];
  if (isRecord(calendarStatus)) {
    const nested = readString(calendarStatus, 'updated_at');
    if (nested) return nested;
  }
  return readString(raw, 'calendar_updated_at') ?? readString(raw, 'updated_at');
}

export function compactHomeListing(raw: HomeRecord): CompactHomeListing {
  const id = homeId(raw);
  const location = nestedRecord(raw, 'location');
  const detail = nestedRecord(raw, 'detail');
  const address = readString(raw, 'address');
  const title =
    readString(raw, 'title')
    ?? (detail ? readString(detail, 'title') : null)
    ?? address;
  const country =
    readString(raw, 'country')
    ?? (location ? readString(location, 'country_code') : null);
  return {
    id,
    title,
    address,
    city: homeCity(raw, detail, location),
    country,
    capacity: readNumber(raw, 'capacity'),
    bedrooms: homeBedrooms(raw, detail),
    guestpoints_per_night: guestpointsPerNight(raw),
    status: describeHomeStatus(raw['status']),
    calendar_status: describeCalendarStatus(raw['calendar_status']),
    min_nights: readNumber(raw, 'min_nights'),
    calendar_updated_at: calendarUpdatedAt(raw),
    url: listingUrl(id, readString(raw, 'url')),
  };
}

function normalizationMeta(warnings: string[] = []): Record<string, unknown> {
  return {
    status_labels: HOME_STATUS_LABEL_DOCUMENTATION,
    calendar_status_labels: CALENDAR_STATUS_LABEL_DOCUMENTATION,
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

function collectNormalizationWarnings(
  payload: unknown,
  strictSuccess: boolean,
  homes: HomeRecord[],
): string[] {
  const warnings: string[] = [];
  if (strictSuccess) {
    if (
      homes.length === 0
      && isRecord(payload)
      && !Array.isArray(payload)
      && !Array.isArray(payload['homes'])
    ) {
      warnings.push(
        'Received /v1/homes/me as an object without a usable homes array.',
      );
    }
    return warnings;
  }
  if (homes.length > 0) {
    warnings.push(
      'Some fields from /v1/homes/me did not match the expected schema; compact listings were built from the raw objects.',
    );
    return warnings;
  }
  if (payload === null || payload === undefined) {
    warnings.push('Received an empty /v1/homes/me response.');
    return warnings;
  }
  warnings.push(
    'Could not normalize /v1/homes/me: expected a top-level array of homes or an object with a homes array.',
  );
  return warnings;
}

export function normalizeMyHomesResponse(payload: unknown, verbose: boolean): unknown {
  if (verbose) {
    return payload;
  }

  const strict = homesResponseSchema.safeParse(payload);
  let homes: HomeRecord[] = [];
  if (strict.success) {
    homes = Array.isArray(strict.data) ? strict.data : (strict.data.homes ?? []);
  } else {
    homes = homesFromPayload(payload);
  }

  const warnings = collectNormalizationWarnings(payload, strict.success, homes);

  if (homes.length === 0 && Array.isArray(payload) && payload.length > 0) {
    warnings.push('No home objects could be read from the /v1/homes/me array.');
  }

  return {
    homes: homes.map((home) => compactHomeListing(home)),
    ...normalizationMeta(warnings),
  };
}

export const listMyHomesArgsSchema = z.object({
  verbose: z.boolean().optional(),
});

/** @internal Used by tests to assert calendar_status object handling */
export function calendarStatusFromHome(raw: HomeRecord): number | null {
  return calendarStatusCode(raw['calendar_status']);
}