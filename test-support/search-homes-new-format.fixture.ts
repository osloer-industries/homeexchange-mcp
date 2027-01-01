/** Synthetic BFF search payload (non-legacy header shape). */
export const SEARCH_HOMES_NEW_FORMAT_FIXTURE = {
  results: [
    {
      id: 7001001,
      title: 'Bright canal-side flat',
      address: 'Keizersgracht 1, Amsterdam, Netherlands',
      capacity: 4,
      gpPerNight: 18,
      minimumOfNights: 2,
      isActive: true,
      is_verified: true,
      exchangeType: 'GuestPoints',
      beds: {
        bedroomsCount: 2,
        bedsCount: 3,
        bedsDetails: { double: 1, single: 1 },
      },
      user: {
        first_name: 'Secret',
        reactivityLevel: 3,
        rating: 4.8,
        reviews: 12,
        response_rate: 0.91,
        profile_picture: 'https://cdn.example/photo.jpg',
      },
      homeRatingsCount: 7,
      lat: 52.37,
      lng: 4.89,
    },
    {
      id: 7001002,
      guestpoint_per_night: 9,
      min_nights: 1,
      capacity: 2,
      isActive: false,
      exchange_types: ['simultaneous'],
      bedrooms: 1,
      user: { reactivityLevel: 1, response_rate: 0.4 },
    },
  ],
  total: 2,
};

/** Legacy header shape (trimmed) for normalization fallbacks. */
export const SEARCH_HOMES_LEGACY_FORMAT_FIXTURE = {
  results: [
    {
      id: 8002001,
      title: 'Legacy listing',
      capacity: 3,
      guestpoint_per_night: 11,
      min_nights: 3,
      is_verified: false,
      bedrooms: 1,
      user: { first_name: 'Hidden', response_rate: 0.75 },
    },
  ],
};