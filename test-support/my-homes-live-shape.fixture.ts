/**
 * Synthetic `/v1/homes/me` array shape observed live (no real account data).
 */
export const MY_HOMES_LIVE_SHAPE_FIXTURE = [
  {
    id: 9_010_001,
    type: 1,
    status: 5,
    capacity: 4,
    guestpoint: 15,
    address: '10 Rue de la Paix',
    country_id: 250,
    calendar_status: { status: 1, updated_at: '2026-11-01T00:00:00+00:00' },
    exchange_nb: 12,
    completion_rate: 0.87,
    is_verified: 1,
    home_gp_by_version: { v1: 15 },
    currentHomeGp: { value: 15 },
    location: {
      country_code: 'FR',
      longitude: 2.331,
      latitude: 48.869,
      exact_coordinates: true,
    },
    detail: { title: 'Central Paris home' },
    user: {
      email: 'owner-one@example.test',
      phone: '+33000000001',
      first_name: 'Alex',
      last_name: 'Example',
    },
  },
  {
    id: 9_010_002,
    type: 2,
    status: -5,
    capacity: 2,
    guestpoint: 8,
    address: '22 Draft Lane',
    country_id: 826,
    calendar_status: { code: 0, label: 'empty' },
    exchange_nb: 0,
    completion_rate: 0.4,
    is_verified: 0,
    location: { country_code: 'GB', longitude: -0.12, latitude: 51.5, exact_coordinates: false },
    detail: {},
    user: {
      email: 'owner-two@example.test',
      phone: '+44000000002',
      first_name: 'Sam',
      last_name: 'Sample',
    },
  },
] as const;