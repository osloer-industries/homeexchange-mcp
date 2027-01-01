import { describe, expect, it } from 'vitest';
import {
  SEARCH_HOMES_LEGACY_FORMAT_FIXTURE,
  SEARCH_HOMES_NEW_FORMAT_FIXTURE,
} from '../../test-support/search-homes-new-format.fixture';
import {
  buildSearchQuery,
  compactSearchListing,
  normalizeSearchHomesResponse,
  searchHomesRequestHeaders,
} from './search-homes';

describe('buildSearchQuery', () => {
  it('maps extended filters to confirmed BFF search_query fields', () => {
    const body = buildSearchQuery({
      bedrooms: 2,
      bathrooms: 1,
      beds: { adults: 2, children: 1, babies: 0 },
      exclude_temporary_beds: true,
      guestpoints_min: 5,
      guestpoints_max: 40,
      verified_only: true,
      responsive_hosts_only: true,
      amenities: ['wifi'],
      surroundings: ['sea'],
      points_of_interest: ['museum'],
      private_room: false,
      primary_residence: true,
      favorites_only: true,
      they_love_my_home: true,
      reverse_search: true,
      preferred_destination: 'Paris',
      collection: true,
      groups: ['family'],
      exclude_animals: true,
      pets_to_care_for: false,
      professional_cleaning: true,
      eco_level: 2,
      sort: 'newest',
      exchange_type: 'reciprocal',
    });

    expect(body).toEqual({
      search_query: {
        guests: { adults: 2, children: 0 },
        bedrooms: 2,
        bathrooms: 1,
        home: { size: { beds: { adults: 2, children: 1, babies: 0 } } },
        guestpoints: { from: 5, to: 40 },
        filters: [
          'no-bed-up',
          'home-verified',
          'response-rate-above-threshold',
          'favouring-my-homes',
        ],
        amenities: ['wifi'],
        surrounding: ['sea'],
        points_of_interest: ['museum'],
        is_private_room: false,
        is_primary: true,
        favorite: true,
        reverse: true,
        preferred_destination: 'Paris',
        luxury: true,
        groups: ['family'],
        exclude_animals: true,
        pets_to_care_for: false,
        has_professional_cleaner: true,
        eco_level: 2,
        sort_type: 'newest',
        exchangeTypes: ['reciprocal'],
      },
    });
  });
});

describe('searchHomesRequestHeaders', () => {
  it('omits the legacy header by default', () => {
    expect(searchHomesRequestHeaders({})).toEqual({ 'X-SEARCH-API-VERSION': 'v2' });
  });

  it('sends the legacy header only when requested', () => {
    expect(searchHomesRequestHeaders({ legacy_response: true })).toEqual({
      'X-SEARCH-API-VERSION': 'v2',
      'X-LEGACY-RESPONSE': 'true',
    });
  });
});

describe('normalizeSearchHomesResponse', () => {
  const secretName = 'Secret';

  it('returns compact listings without host PII for the new BFF shape', () => {
    const result = normalizeSearchHomesResponse(SEARCH_HOMES_NEW_FORMAT_FIXTURE, false);
    expect(result).toMatchObject({
      total: 2,
      homes: expect.arrayContaining([
        expect.objectContaining({
          id: '7001001',
          title: 'Bright canal-side flat',
          bedrooms: 2,
          beds: 3,
          guestpoints_per_night: 18,
          min_nights: 2,
          verified: true,
          host: {
            active: true,
            response_rate: 0.91,
            reactivity: { code: 3, label: 'high' },
          },
          ratings: {
            home_reviews_count: 7,
            host_rating: 4.8,
            host_reviews_count: 12,
          },
          exchange_type: 'GuestPoints',
        }),
      ]),
    });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain(secretName);
    expect(serialized).not.toContain('profile_picture');
  });

  it('falls back to legacy field names', () => {
    const raw = SEARCH_HOMES_LEGACY_FORMAT_FIXTURE.results[0];
    if (!raw) {
      throw new Error('fixture missing legacy listing');
    }
    const listing = compactSearchListing(raw);
    expect(listing).toMatchObject({
      id: '8002001',
      guestpoints_per_night: 11,
      min_nights: 3,
      bedrooms: 1,
      host: { response_rate: 0.75 },
    });
    expect(JSON.stringify(listing)).not.toContain('Hidden');
  });

  it('preserves the raw payload when verbose is true', () => {
    expect(normalizeSearchHomesResponse(SEARCH_HOMES_NEW_FORMAT_FIXTURE, true))
      .toEqual(SEARCH_HOMES_NEW_FORMAT_FIXTURE);
  });
});