import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  accountTools,
  handleAccount,
  normalizeDashboardBanner,
  normalizeGuestPointsResponse,
  normalizeTheyLoveCounts,
  normalizeTheyLoveFolders,
} from './account';
import { normalizeWishlistsResponse } from './favorites';

const apiMock = vi.hoisted(() => ({
  bff: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  get: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}));

vi.mock('../api', () => ({ api: apiMock }));

describe('account tools', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.bff.mockResolvedValue({});
    apiMock.get.mockResolvedValue({});
  });

  it('registers the expected account tools', () => {
    expect(accountTools.map((tool) => tool.name)).toEqual([
      'list_wishlists',
      'list_they_love_my_home_folders',
      'list_they_love_my_home_counts',
      'list_homes_that_favorited_mine',
      'get_saved_search_homes',
      'get_guestpoints_balance',
      'get_dashboard_banner',
    ]);
  });

  it('routes list_wishlists to the BFF wishlists endpoint', async () => {
    apiMock.bff.mockResolvedValueOnce({
      data: [{ id: 1, title: 'Summer' }],
      total: 1,
      page: 1,
    });
    await expect(handleAccount('list_wishlists', { limit: 10, page: 2 })).resolves.toMatchObject({
      wishlists: [{ id: '1', title: 'Summer' }],
      total: 1,
    });
    expect(apiMock.bff).toHaveBeenCalledWith('/wishlists', { page: '2', limit: '10' });
  });

  it('routes they-love-my-home endpoints', async () => {
    apiMock.bff.mockResolvedValueOnce({
      folders: [{ homeId: 9, title: 'Home', isOffline: false }],
    });
    await expect(handleAccount('list_they_love_my_home_folders', {})).resolves.toEqual({
      folders: [{ home_id: '9', title: 'Home', image_url: null, is_offline: false }],
    });
    expect(apiMock.bff).toHaveBeenCalledWith('/they-love-my-home/folders');

    apiMock.bff.mockResolvedValueOnce({ counts: [{ homeId: 9, count: 3 }] });
    await expect(handleAccount('list_they_love_my_home_counts', {})).resolves.toEqual({
      counts: [{ home_id: '9', count: 3 }],
    });
    expect(apiMock.bff).toHaveBeenCalledWith('/they-love-my-home/folder-counts');
  });

  it('routes home favoriters and saved search homes with pagination', async () => {
    apiMock.bff.mockResolvedValueOnce({
      homecards: [{ id: 4, homeId: 40, capacity: 4, gpPerNight: 12, location: { city: 'Lisbon' } }],
      total: 1,
      page: 1,
    });
    await expect(
      handleAccount('list_homes_that_favorited_mine', { home_id: '40', limit: 5 }),
    ).resolves.toMatchObject({
      homes: [{ home_id: '40', city: 'Lisbon', gp_per_night: 12 }],
      total: 1,
    });
    expect(apiMock.bff).toHaveBeenCalledWith('/favorites/homes/40/homecards', {
      page: '1',
      limit: '5',
    });

    apiMock.bff.mockResolvedValueOnce({
      homes: [{ homeId: 2, capacity: 2, isVerified: true }],
      total: 1,
    });
    await handleAccount('get_saved_search_homes', { search_id: 'abc', page: 2 });
    expect(apiMock.bff).toHaveBeenCalledWith('/search/saved-searches/abc/homes', {
      page: '2',
      limit: '20',
    });
  });

  it('merges guestpoints navigation and achievements payloads', async () => {
    apiMock.bff.mockResolvedValueOnce({
      balance: 100,
      achievementsTitle: 'Earn more',
      expiringReward: { status: 'soon' },
    });
    apiMock.get.mockResolvedValueOnce({
      gp_balance: 100,
      gp_reward_balance_to_expire: 5,
      next_steps: [{ value: 50, step_translated: 'Complete profile', step_link: '/profile' }],
    });

    await expect(handleAccount('get_guestpoints_balance', {})).resolves.toMatchObject({
      balance: 100,
      achievements_title: 'Earn more',
      expiring_reward: { status: 'soon', gp_to_expire: 5 },
      next_steps: [{ value: 50, step: 'Complete profile', link: '/profile' }],
    });
    expect(apiMock.bff).toHaveBeenCalledWith('/navigation-bar/guestpoints');
    expect(apiMock.get).toHaveBeenCalledWith('/v1/transfer/achievements');
  });

  it('routes the dashboard banner on api.homeexchange.com', async () => {
    apiMock.get.mockResolvedValueOnce({
      type: 'finalize_exchange',
      params: { conversation_id: 99, first_name: 'Alex' },
    });
    await expect(handleAccount('get_dashboard_banner', {})).resolves.toEqual({
      active: true,
      banner: {
        type: 'finalize_exchange',
        params: { conversation_id: 99, first_name: 'Alex' },
      },
    });
    expect(apiMock.get).toHaveBeenCalledWith('/v1/notification/headband');
  });

  it('rejects unknown account tools', async () => {
    await expect(handleAccount('missing', {})).rejects.toThrow('Unknown account tool: missing');
  });
});

describe('account normalizers', () => {
  it('compacts wishlists', () => {
    expect(
      normalizeWishlistsResponse(
        { data: [{ id: 2, title: 'Trip', createdAt: '2024-01-01', inquiries: 1 }], total: 1 },
        false,
      ),
    ).toMatchObject({ wishlists: [{ id: '2', title: 'Trip', inquiries: 1 }] });
  });

  it('normalizes they-love payloads and guestpoints', () => {
    expect(
      normalizeTheyLoveFolders({ folders: [{ homeId: 1, title: 'A' }] }, false),
    ).toEqual({ folders: [{ home_id: '1', title: 'A', image_url: null, is_offline: null }] });
    expect(normalizeTheyLoveCounts({ counts: [{ homeId: 1, count: 2 }] }, false)).toEqual({
      counts: [{ home_id: '1', count: 2 }],
    });
    expect(
      normalizeGuestPointsResponse(
        { balance: 10, achievements: [{ step: 'a', value: 1 }] },
        { gp_balance: 10, next_steps: [] },
        false,
      ),
    ).toMatchObject({ balance: 10, navigation_achievements: [{ step: 'a', value: 1 }] });
  });

  it('handles inactive dashboard banners', () => {
    expect(normalizeDashboardBanner(null, false)).toEqual({ active: false, banner: null });
    expect(normalizeDashboardBanner({}, false)).toEqual({ active: false, banner: null });
  });
});