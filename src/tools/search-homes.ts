import { z } from 'zod';
import {
  describeReactivityLevel,
  REACTIVITY_LEVEL_LABEL_DOCUMENTATION,
} from '../domain/host-reactivity';
import {
  cityFromCommaSeparatedAddress,
  homeId,
  isRecord,
  listingUrl,
  nestedRecord,
  readBoolean,
  readNumber,
  readNumberFromKeys,
  readString,
  readStringFromKeys,
  type HomeRecord,
} from './listing-record';

const bedsFilterSchema = z.object({
  adults: z.number().int().min(0).optional(),
  children: z.number().int().min(0).optional(),
  babies: z.number().int().min(0).optional(),
});

export const searchHomesArgsSchema = z.object({
  adults: z.number().int().min(0).optional(),
  children: z.number().int().min(0).optional(),
  guests: z.number().int().min(1).optional(),
  checkin: z.string().optional(),
  checkout: z.string().optional(),
  exchange_type: z
    .enum(['GuestPoints', 'simultaneous', 'non_simultaneous', 'reciprocal'])
    .optional()
    .describe('Exchange type filter (`exchangeTypes` in BFF). `reciprocal` was missing from earlier MCP builds.'),
  home_type: z.enum(['house', 'apartment', 'other']).optional(),
  limit: z.number().int().optional(),
  location: z.string().optional(),
  offset: z.number().int().optional(),
  verbose: z.boolean().optional().describe('Return the raw BFF JSON instead of compact listings.'),
  legacy_response: z
    .boolean()
    .optional()
    .describe('Request the legacy BFF shape via `X-LEGACY-RESPONSE: true` (omitted by default).'),
  bedrooms: z.number().int().min(0).optional().describe('Minimum bedrooms (`search_query.bedrooms`).'),
  bathrooms: z.number().int().min(0).optional().describe('Minimum bathrooms (`search_query.bathrooms`).'),
  beds: bedsFilterSchema
    .optional()
    .describe('Bed counts (`search_query.home.size.beds.*`), distinct from guest headcount.'),
  exclude_temporary_beds: z
    .boolean()
    .optional()
    .describe('Exclude temporary beds (`filters: ["no-bed-up"]`).'),
  guestpoints_min: z.number().int().min(0).optional().describe('Minimum GuestPoints per night (`guestpoints.from`).'),
  guestpoints_max: z.number().int().min(0).optional().describe('Maximum GuestPoints per night (`guestpoints.to`).'),
  verified_only: z.boolean().optional().describe('Verified homes only (`filters: ["home-verified"]`).'),
  responsive_hosts_only: z
    .boolean()
    .optional()
    .describe('Response rate at or above average (`filters: ["response-rate-above-threshold"]`).'),
  amenities: z.array(z.string().min(1)).optional().describe('Amenity slugs (`search_query.amenities`).'),
  surroundings: z.array(z.string().min(1)).optional().describe('Surrounding tags (`search_query.surrounding`).'),
  points_of_interest: z.array(z.string().min(1)).optional().describe('Points of interest (`search_query.points_of_interest`).'),
  private_room: z.boolean().optional().describe('Private room vs entire place (`search_query.is_private_room`).'),
  primary_residence: z.boolean().optional().describe('Primary residence only (`search_query.is_primary`).'),
  favorites_only: z.boolean().optional().describe('Only your favourites (`search_query.favorite`).'),
  they_love_my_home: z
    .boolean()
    .optional()
    .describe('Hosts who favour your homes (`filters: ["favouring-my-homes"]`).'),
  reverse_search: z.boolean().optional().describe('Reverse search mode (`search_query.reverse`).'),
  preferred_destination: z.string().optional().describe('Preferred destination for reverse search.'),
  collection: z.boolean().optional().describe('Luxury collection (`search_query.luxury`).'),
  groups: z.array(z.union([z.string().min(1), z.number().int()])).optional().describe('Group filter (`search_query.groups`).'),
  exclude_animals: z.boolean().optional().describe('Exclude homes with animals (`search_query.exclude_animals`).'),
  pets_to_care_for: z.boolean().optional().describe('Pets to care for (`search_query.pets_to_care_for`).'),
  professional_cleaning: z
    .boolean()
    .optional()
    .describe('Professional cleaner available (`search_query.has_professional_cleaner`).'),
  eco_level: z.number().int().optional().describe('Eco level filter (`search_query.eco_level`).'),
  sort: z
    .enum(['relevance', 'newest', 'most_recent_availabilities'])
    .optional()
    .describe('Sort order (`search_query.sort_type`). Ranking effect not verified on anonymous search.'),
});

export type SearchHomesArgs = z.infer<typeof searchHomesArgsSchema>;

export type CompactSearchListing = {
  id: string;
  title: string | null;
  location: {
    address: string | null;
    city: string | null;
    country: string | null;
  };
  bedrooms: number | null;
  beds: number | null;
  capacity: number | null;
  guestpoints_per_night: number | null;
  min_nights: number | null;
  verified: boolean | null;
  host: {
    active: boolean | null;
    response_rate: number | null;
    reactivity: ReturnType<typeof describeReactivityLevel>;
  };
  ratings: {
    home_reviews_count: number | null;
    host_rating: number | null;
    host_reviews_count: number | null;
  };
  exchange_type: string | null;
  url: string | null;
};

function appendFilter(filters: string[], enabled: boolean | undefined, slug: string): void {
  if (enabled) {
    filters.push(slug);
  }
}

function assignOptional(
  query: Record<string, unknown>,
  key: string,
  value: unknown,
): void {
  if (value !== undefined) {
    query[key] = value;
  }
}

function applyCoreSearchQuery(
  query: Record<string, unknown>,
  args: SearchHomesArgs,
  location?: { locationId: string; provider: string },
): void {
  if (args.checkin && args.checkout) {
    query['dateRanges'] = [{ from: args.checkin, to: args.checkout }];
  }
  if (location) {
    query['locationId'] = location.locationId;
    query['provider'] = location.provider;
  }
  if (args.exchange_type) {
    query['exchangeTypes'] = [args.exchange_type];
  }
  if (args.home_type) {
    query['homeTypes'] = [args.home_type];
  }
  assignOptional(query, 'bedrooms', args.bedrooms);
  assignOptional(query, 'bathrooms', args.bathrooms);
  assignOptional(query, 'eco_level', args.eco_level);
  if (args.sort) {
    query['sort_type'] = args.sort;
  }
}

function applyBedSizeFilter(query: Record<string, unknown>, beds?: SearchHomesArgs['beds']): void {
  if (!beds) {
    return;
  }
  const bedsPayload: Record<string, number> = {};
  assignOptional(bedsPayload, 'adults', beds.adults);
  assignOptional(bedsPayload, 'children', beds.children);
  assignOptional(bedsPayload, 'babies', beds.babies);
  if (Object.keys(bedsPayload).length > 0) {
    query['home'] = { size: { beds: bedsPayload } };
  }
}

function applyGuestpointsRange(query: Record<string, unknown>, args: SearchHomesArgs): void {
  if (args.guestpoints_min === undefined && args.guestpoints_max === undefined) {
    return;
  }
  const guestpoints: Record<string, number> = {};
  assignOptional(guestpoints, 'from', args.guestpoints_min);
  assignOptional(guestpoints, 'to', args.guestpoints_max);
  query['guestpoints'] = guestpoints;
}

function applySlugFilters(query: Record<string, unknown>, args: SearchHomesArgs): void {
  const filters: string[] = [];
  appendFilter(filters, args.exclude_temporary_beds, 'no-bed-up');
  appendFilter(filters, args.verified_only, 'home-verified');
  appendFilter(filters, args.responsive_hosts_only, 'response-rate-above-threshold');
  appendFilter(filters, args.they_love_my_home, 'favouring-my-homes');
  if (filters.length > 0) {
    query['filters'] = filters;
  }
}

function applyArrayFilters(query: Record<string, unknown>, args: SearchHomesArgs): void {
  if (args.amenities?.length) {
    query['amenities'] = args.amenities;
  }
  if (args.surroundings?.length) {
    query['surrounding'] = args.surroundings;
  }
  if (args.points_of_interest?.length) {
    query['points_of_interest'] = args.points_of_interest;
  }
  if (args.groups?.length) {
    query['groups'] = args.groups;
  }
}

function applyBooleanSearchFlags(query: Record<string, unknown>, args: SearchHomesArgs): void {
  assignOptional(query, 'is_private_room', args.private_room);
  assignOptional(query, 'is_primary', args.primary_residence);
  assignOptional(query, 'reverse', args.reverse_search);
  assignOptional(query, 'exclude_animals', args.exclude_animals);
  assignOptional(query, 'pets_to_care_for', args.pets_to_care_for);
  if (args.favorites_only) {
    query['favorite'] = true;
  }
  if (args.collection) {
    query['luxury'] = true;
  }
  if (args.professional_cleaning) {
    query['has_professional_cleaner'] = true;
  }
  if (args.preferred_destination) {
    query['preferred_destination'] = args.preferred_destination;
  }
}

export function buildSearchQuery(
  args: SearchHomesArgs,
  location?: { locationId: string; provider: string },
): Record<string, unknown> {
  const query: Record<string, unknown> = {
    guests: {
      adults: args.adults ?? args.guests ?? 2,
      children: args.children ?? 0,
    },
  };
  applyCoreSearchQuery(query, args, location);
  applyBedSizeFilter(query, args.beds);
  applyGuestpointsRange(query, args);
  applySlugFilters(query, args);
  applyArrayFilters(query, args);
  applyBooleanSearchFlags(query, args);
  return { search_query: query };
}

export function searchHomesRequestHeaders(args: SearchHomesArgs): Record<string, string> {
  const headers: Record<string, string> = { 'X-SEARCH-API-VERSION': 'v2' };
  if (args.legacy_response) {
    headers['X-LEGACY-RESPONSE'] = 'true';
  }
  return headers;
}

function exchangeTypeFromRaw(raw: HomeRecord): string | null {
  const direct = readString(raw, 'exchangeType') ?? readString(raw, 'exchange_type');
  if (direct) {
    return direct;
  }
  const types = raw['exchange_types'];
  if (Array.isArray(types) && types.length > 0) {
    const first = types[0];
    if (typeof first === 'string') {
      return first;
    }
  }
  const exchangeTypes = raw['exchangeTypes'];
  if (Array.isArray(exchangeTypes) && exchangeTypes.length > 0) {
    const first = exchangeTypes[0];
    if (typeof first === 'string') {
      return first;
    }
  }
  return null;
}

function bedroomsFromRaw(raw: HomeRecord): number | null {
  const beds = nestedRecord(raw, 'beds');
  return readNumberFromKeys(beds, ['bedroomsCount', 'bedrooms_count'])
    ?? readNumberFromKeys(raw, ['bedrooms', 'bedroom_nb']);
}

function bedsCountFromRaw(raw: HomeRecord): number | null {
  const beds = nestedRecord(raw, 'beds');
  return readNumberFromKeys(beds, ['bedsCount', 'beds_count'])
    ?? readNumber(raw, 'beds_count');
}

function guestpointsFromRaw(raw: HomeRecord): number | null {
  return readNumberFromKeys(raw, ['gpPerNight', 'guestpoint_per_night', 'guestpoints_per_night', 'guestpoint']);
}

function minNightsFromRaw(raw: HomeRecord): number | null {
  return readNumberFromKeys(raw, ['minimumOfNights', 'min_nights', 'minimum_of_nights']);
}

function verifiedFromRaw(raw: HomeRecord): boolean | null {
  return readBoolean(raw, 'is_verified') ?? readBoolean(raw, 'verified');
}

function hostBlock(raw: HomeRecord): CompactSearchListing['host'] {
  const user = nestedRecord(raw, 'user');
  const responseRate = readNumberFromKeys(user, ['response_rate', 'responseRate']);
  return {
    active: readBoolean(raw, 'isActive') ?? readBoolean(raw, 'is_active'),
    response_rate: responseRate,
    reactivity: describeReactivityLevel(user?.['reactivityLevel'] ?? user?.['reactivity_level']),
  };
}

function ratingsBlock(raw: HomeRecord): CompactSearchListing['ratings'] {
  const user = nestedRecord(raw, 'user');
  return {
    home_reviews_count: readNumberFromKeys(raw, ['homeRatingsCount', 'home_ratings_count', 'ratings_count']),
    host_rating: readNumberFromKeys(user, ['rating', 'average_rating']),
    host_reviews_count: readNumberFromKeys(user, ['reviews', 'reviews_count']),
  };
}

export function compactSearchListing(raw: HomeRecord): CompactSearchListing {
  const id = homeId(raw);
  const location = nestedRecord(raw, 'location');
  const address = readString(raw, 'address');
  const title = readString(raw, 'title') ?? address;
  const city =
    readString(raw, 'city')
    ?? readStringFromKeys(location, ['city', 'locality', 'admin3'])
    ?? cityFromCommaSeparatedAddress(address);
  const country = readString(raw, 'country') ?? readStringFromKeys(location, ['country_code', 'country']);

  return {
    id,
    title,
    location: { address, city, country },
    bedrooms: bedroomsFromRaw(raw),
    beds: bedsCountFromRaw(raw),
    capacity: readNumber(raw, 'capacity'),
    guestpoints_per_night: guestpointsFromRaw(raw),
    min_nights: minNightsFromRaw(raw),
    verified: verifiedFromRaw(raw),
    host: hostBlock(raw),
    ratings: ratingsBlock(raw),
    exchange_type: exchangeTypeFromRaw(raw),
    url: listingUrl(id, readString(raw, 'url')),
  };
}

const searchResponseSchema = z.object({
  homes: z.array(z.record(z.string(), z.unknown())).optional(),
  results: z.array(z.record(z.string(), z.unknown())).optional(),
}).catchall(z.unknown());

function homesFromSearchPayload(payload: unknown): HomeRecord[] {
  if (isRecord(payload)) {
    const list = payload['results'] ?? payload['homes'];
    if (Array.isArray(list)) {
      return list.filter(isRecord);
    }
  }
  return [];
}

export function normalizeSearchHomesResponse(payload: unknown, verbose: boolean): unknown {
  if (verbose) {
    return payload;
  }

  const strict = searchResponseSchema.safeParse(payload);
  const homes = strict.success
    ? (strict.data.results ?? strict.data.homes ?? []).filter(isRecord)
  : homesFromSearchPayload(payload);

  const warnings: string[] = [];
  if (!strict.success && homes.length === 0 && payload !== null && payload !== undefined) {
    warnings.push('Could not parse search response; expected `results` or `homes` arrays.');
  }

  return {
    homes: homes.map((home) => compactSearchListing(home)),
    total: isRecord(payload) && typeof payload['total'] === 'number' ? payload['total'] : homes.length,
    reactivity_labels: REACTIVITY_LEVEL_LABEL_DOCUMENTATION,
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}