import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleListFavorites, normalizeListFavoritesResponse } from './favorites';

const apiMock = vi.hoisted(() => ({
  bff: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}));

vi.mock('../api', () => ({ api: apiMock }));

describe('favorites tools', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.bff.mockResolvedValue({});
  });

  it('normalizes favorites with wishlist references', () => {
    const payload = {
      data: [
        {
          id: 10,
          wishlistId: 3,
          homeId: 99,
          capacity: 2,
          gpPerNight: 8,
          location: { city: 'Paris', country_code: 'FR' },
        },
      ],
      total: 1,
      page: 1,
    };
    expect(normalizeListFavoritesResponse(payload, false)).toMatchObject({
      favorites: [
        {
          home_id: '99',
          wishlist_id: '3',
          favorite_id: '10',
          city: 'Paris',
          country: 'FR',
        },
      ],
      total: 1,
    });
  });

  it('passes wishlist filter and pagination to the BFF', async () => {
    apiMock.bff.mockResolvedValueOnce({ data: [] });
    await handleListFavorites({ wishlist_id: '7', page: 2, limit: 15 });
    expect(apiMock.bff).toHaveBeenCalledWith('/favorites', {
      page: '2',
      limit: '15',
      format: 'full',
      wishlistId: '7',
    });
  });

  it('preserves raw favorites when verbose is true', async () => {
    const raw = { data: [{ id: 1 }] };
    apiMock.bff.mockResolvedValueOnce(raw);
    await expect(handleListFavorites({ verbose: true })).resolves.toEqual(raw);
  });
});