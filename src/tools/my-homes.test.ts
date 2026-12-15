import { describe, expect, it } from 'vitest';
import { compactHomeListing, normalizeMyHomesResponse } from './my-homes';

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

  it('normalizes object-shaped responses and invalid payloads', () => {
    expect(normalizeMyHomesResponse({ homes: [{ id: 7, status: -5 }] }, false)).toMatchObject({
      homes: [{ id: '7', status: { code: -5, label: 'incomplete' } }],
    });
    expect(normalizeMyHomesResponse(null, false)).toEqual({
      homes: [],
      status_labels: expect.any(Object),
      calendar_status_labels: expect.any(Object),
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
});