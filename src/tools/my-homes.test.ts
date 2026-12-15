import { describe, expect, it } from 'vitest';
import { MY_HOMES_LIVE_SHAPE_FIXTURE } from '../../test-support/my-homes-live-shape.fixture';
import { calendarStatusFromHome, compactHomeListing, normalizeMyHomesResponse } from './my-homes';

const SECRET_EMAIL = 'secret@example.com';

describe('normalizeMyHomesResponse', () => {
  it('returns a compact listing without embedded user PII', () => {
    const payload = [
      {
        id: 42,
        title: 'Cozy flat',
        city: 'Lisbon',
        country: 'PT',
        capacity: 4,
        bedrooms: 2,
        guestpoints_per_night: 12,
        status: 5,
        calendar_status: 1,
        min_nights: 3,
        calendar_updated_at: '2026-01-01',
        user: { email: SECRET_EMAIL, phone: '123' },
      },
    ];

    const compact = normalizeMyHomesResponse(payload, false);
    expect(compact).toMatchObject({
      homes: [{
        id: '42',
        title: 'Cozy flat',
        status: { code: 5, label: 'published' },
        calendar_status: { code: 1, label: 'configured' },
      }],
    });
    expect(JSON.stringify(compact)).not.toContain(SECRET_EMAIL);
  });

  it('normalizes the live top-level array shape with object calendar_status', () => {
    const result = normalizeMyHomesResponse(MY_HOMES_LIVE_SHAPE_FIXTURE, false);
    expect(result).toMatchObject({
      homes: [
        {
          id: '9010001',
          title: 'Central Paris home',
          address: '10 Rue de la Paix, Paris, France',
          city: 'Paris',
          bedrooms: 2,
          country: 'FR',
          status: { code: 5, label: 'published' },
          calendar_status: { code: 1, label: 'configured' },
          calendar_updated_at: '2026-11-01T00:00:00+00:00',
          guestpoints_per_night: 15,
        },
        {
          id: '9010002',
          city: 'Bristol',
          bedrooms: 1,
          status: { code: -5, label: 'incomplete' },
          calendar_status: { code: 0, label: 'not_configured' },
        },
      ],
    });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain('owner-one@example.test');
    expect(serialized).not.toContain('owner-two@example.test');
    expect(calendarStatusFromHome(MY_HOMES_LIVE_SHAPE_FIXTURE[0])).toBe(1);
  });

  it('normalizes object-shaped responses and surfaces warnings for unusable payloads', () => {
    expect(normalizeMyHomesResponse({ homes: [{ id: 7, status: -5 }] }, false)).toMatchObject({
      homes: [{ id: '7', status: { code: -5, label: 'incomplete' } }],
    });
    const empty = normalizeMyHomesResponse(null, false);
    expect(empty).toMatchObject({
      homes: [],
      warnings: expect.arrayContaining([expect.stringContaining('empty /v1/homes/me')]),
    });
    expect(normalizeMyHomesResponse({}, false)).toMatchObject({
      homes: [],
      warnings: expect.arrayContaining([expect.stringContaining('without a usable homes array')]),
    });
  });

  it('preserves the raw payload when verbose is true', () => {
    const payload = { homes: [{ id: 1, user: { email: SECRET_EMAIL } }] };
    expect(normalizeMyHomesResponse(payload, true)).toEqual(payload);
  });
});

describe('compactHomeListing', () => {
  it('maps unknown status codes to unknown labels', () => {
    expect(compactHomeListing({ id: 9, status: 99 }).status).toEqual({ code: 99, label: 'unknown' });
  });

  it('resolves city from detail, location, translated_admins, then comma-separated address', () => {
    const multiPartAddress = '1 Main St, Fallback City, ZZ';
    const adminCity = 'Admin City';
    expect(compactHomeListing({
      id: 1,
      address: multiPartAddress,
      detail: { city: 'Detail City' },
      translated_admins: { admin3: adminCity },
    }).city).toBe('Detail City');

    expect(compactHomeListing({
      id: 2,
      address: multiPartAddress,
      location: { city: 'Location City' },
      translated_admins: { admin3: adminCity },
    }).city).toBe('Location City');

    expect(compactHomeListing({
      id: 3,
      address: multiPartAddress,
      translated_admins: { admin3: adminCity },
    }).city).toBe(adminCity);

    expect(compactHomeListing({
      id: 4,
      address: multiPartAddress,
    }).city).toBe('Fallback City');

    expect(compactHomeListing({
      id: 5,
      address: 'Single line street only',
    }).city).toBeNull();
  });

  it('reads bedrooms from detail when top-level bedrooms are absent', () => {
    expect(compactHomeListing({ id: 6, detail: { bedroom_nb: 3 } }).bedrooms).toBe(3);
  });
});