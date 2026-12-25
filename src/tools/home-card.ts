import {
  homeIdFromRecord,
  idString,
  isJsonRecord,
  nestedRecord,
  readBoolean,
  readNumber,
  readNumberFromKeys,
  readString,
  readStringFromKeys,
  type JsonRecord,
} from './record-access';

export type CompactDiscoverHome = {
  contact_allowed: boolean | null;
  capacity: number | null;
  city: string | null;
  country: string | null;
  gp_per_night: number | null;
  home_id: string;
  host_user_id: string | null;
  is_active: boolean | null;
  is_private_room: boolean | null;
  is_verified: boolean | null;
  min_nights: number | null;
  ratings_count: number | null;
  title: string | null;
  url: string | null;
};

function titleFromTranslations(translations: JsonRecord | undefined): string | null {
  if (!translations) return null;
  const en = nestedRecord(translations, 'en');
  return readStringFromKeys(en, ['title', 'name']) ?? readStringFromKeys(translations, ['title', 'name']);
}

function locationFields(location: JsonRecord | undefined): { city: string | null; country: string | null } {
  if (!location) return { city: null, country: null };
  return {
    city: readStringFromKeys(location, ['city', 'locality', 'admin3', 'name']),
    country: readStringFromKeys(location, ['country_code', 'country', 'countryCode']),
  };
}

function listingUrl(homeId: string): string | null {
  if (homeId === 'unknown') return null;
  return `https://www.homeexchange.com/en/home/${homeId}`;
}

function hostUserId(user: JsonRecord | undefined): string | null {
  if (!user) return null;
  return idString(user['id']) ?? idString(user['userId']) ?? idString(user['user_id']);
}

export function compactDiscoverHome(raw: JsonRecord): CompactDiscoverHome {
  const home_id = homeIdFromRecord(raw);
  const location = nestedRecord(raw, 'location');
  const translations = nestedRecord(raw, 'translations');
  const user = nestedRecord(raw, 'user');
  const { city, country } = locationFields(location);
  const title = readString(raw, 'title') ?? titleFromTranslations(translations);

  return {
    home_id,
    title,
    city,
    country,
    capacity: readNumber(raw, 'capacity'),
    gp_per_night: readNumberFromKeys(raw, ['gpPerNight', 'gp_per_night', 'guestpoints_per_night']),
    min_nights: readNumberFromKeys(raw, ['minimumOfNights', 'minimum_of_nights', 'min_nights']),
    is_verified: readBoolean(raw, 'isVerified') ?? readBoolean(raw, 'is_verified'),
    is_private_room: readBoolean(raw, 'isPrivateRoom') ?? readBoolean(raw, 'is_private_room'),
    is_active: readBoolean(raw, 'isActive') ?? readBoolean(raw, 'is_active'),
    contact_allowed: readBoolean(raw, 'contactAllowed') ?? readBoolean(raw, 'contact_allowed'),
    ratings_count: readNumberFromKeys(raw, ['homeRatingsCount', 'home_ratings_count', 'ratings_count']),
    host_user_id: hostUserId(user),
    url: listingUrl(home_id),
  };
}

export function discoverHomesFromPayload(payload: unknown, listKey: 'homecards' | 'homes' | 'favorites'): JsonRecord[] {
  if (Array.isArray(payload)) {
    return payload.filter(isJsonRecord);
  }
  if (isJsonRecord(payload) && Array.isArray(payload[listKey])) {
    return payload[listKey].filter(isJsonRecord);
  }
  if (isJsonRecord(payload) && Array.isArray(payload['data'])) {
    return payload['data'].filter(isJsonRecord);
  }
  return [];
}

export function paginationFromPayload(payload: unknown): { page: number | null; total: number | null } {
  if (!isJsonRecord(payload)) return { page: null, total: null };
  return {
    page: readNumber(payload, 'page'),
    total: readNumber(payload, 'total'),
  };
}

export function normalizeDiscoverHomesResponse(
  payload: unknown,
  listKey: 'homecards' | 'homes' | 'favorites',
  verbose: boolean,
): unknown {
  if (verbose) return payload;
  const homes = discoverHomesFromPayload(payload, listKey);
  const { page, total } = paginationFromPayload(payload);
  const bounds = isJsonRecord(payload) ? nestedRecord(payload, 'bounds') : undefined;
  return {
    homes: homes.map((home) => compactDiscoverHome(home)),
    total: total ?? homes.length,
    page,
    ...(bounds ? { bounds } : {}),
  };
}