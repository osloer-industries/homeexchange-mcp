import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONVERSATION_SEARCH_FIXTURE,
  CONVERSATION_STATS_FIXTURE,
  HOME_CALENDAR_BATCH_FIXTURE,
  MY_EXCHANGES_FIXTURE,
} from '../../test-support/account-tools.fixture';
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
  post: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}));

vi.mock('../api', () => ({ api: apiMock }));

const SECRET_EMAIL = 'partner@example.test';

describe('account tools', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.bff.mockResolvedValue({});
    apiMock.get.mockResolvedValue({});
    apiMock.post.mockResolvedValue({});
  });

  it('registers all account tools with read-only annotations', () => {
    expect(accountTools.map((tool) => tool.name)).toEqual([
      'list_my_exchanges',
      'get_conversation_stats',
      'search_conversations',
      'get_home_calendars',
      'list_wishlists',
      'list_they_love_my_home_folders',
      'list_they_love_my_home_counts',
      'list_homes_that_favorited_mine',
      'get_saved_search_homes',
      'get_guestpoints_balance',
      'get_dashboard_banner',
    ]);
    for (const tool of accountTools) {
      expect(tool.annotations).toEqual({ readOnlyHint: true });
    }
  });

  it('lists exchanges with filter pagination and compact output', async () => {
    apiMock.get.mockResolvedValueOnce(MY_EXCHANGES_FIXTURE);

    const result = await handleAccount('list_my_exchanges', {
      filter: 'upcoming',
      limit: 5,
      offset: 0,
    });

    expect(apiMock.get).toHaveBeenCalledWith('/v1/exchanges/user/me', {
      filter: 'upcoming',
      limit: '5',
      offset: '0',
    });
    expect(result).toMatchObject({
      exchanges: [{
        id: '88001',
        conversation_id: '55001',
        guest_home_id: '9010001',
        host_home_id: '9020002',
        partner_user_id: '42001',
      }],
      total_count: 2,
    });
    expect(JSON.stringify(result)).not.toContain(SECRET_EMAIL);
  });

  it('returns raw exchanges when verbose is true', async () => {
    apiMock.get.mockResolvedValueOnce(MY_EXCHANGES_FIXTURE);
    await expect(
      handleAccount('list_my_exchanges', { verbose: true }),
    ).resolves.toEqual(MY_EXCHANGES_FIXTURE);
  });

  it('fetches conversation stats from the stats endpoint', async () => {
    apiMock.get.mockResolvedValueOnce(CONVERSATION_STATS_FIXTURE);

    const result = await handleAccount('get_conversation_stats', {});
    expect(apiMock.get).toHaveBeenCalledWith('/v1/conversations/stats/me');
    expect(result).toEqual({
      stats: {
        unread_count: 4,
        unanswered_count: 2,
        total_count: 18,
        archived_count: 5,
      },
    });
  });

  it('searches conversations and returns compact hits', async () => {
    apiMock.post.mockResolvedValueOnce(CONVERSATION_SEARCH_FIXTURE);

    const result = await handleAccount('search_conversations', {
      query: 'Lisbon',
      limit: 10,
    });

    expect(apiMock.post).toHaveBeenCalledWith('/v1/conversations/search', { query: 'Lisbon' });
    expect(result).toMatchObject({
      conversations: [{
        id: '77001',
        unread: true,
        exchange_status: 'preapproved',
      }],
    });
    expect(JSON.stringify(result)).not.toContain('full body should not leak');
  });

  it('fetches calendars via the batch endpoint when available', async () => {
    apiMock.get.mockResolvedValueOnce(HOME_CALENDAR_BATCH_FIXTURE);

    const result = await handleAccount('get_home_calendars', { home_ids: ['9010001'] });

    expect(apiMock.get).toHaveBeenCalledWith('/v1/homes/calendars', { homeIds: '9010001' });
    expect(result).toMatchObject({
      calendars: {
        '9010001': {
          home_id: '9010001',
          day_count: 2,
        },
      },
    });
  });

  it('falls back to single-home calendar calls when batch fetch fails', async () => {
    apiMock.get
      .mockRejectedValueOnce(new Error('batch unavailable'))
      .mockResolvedValueOnce({ calendar: [{ date: '2026-08-01', status: 'blocked' }] });

    const result = await handleAccount('get_home_calendars', { home_ids: ['42'] });

    expect(apiMock.get).toHaveBeenNthCalledWith(1, '/v1/homes/calendars', { homeIds: '42' });
    expect(apiMock.get).toHaveBeenNthCalledWith(2, '/v1/homes/42/calendar');
    expect(result).toMatchObject({
      calendars: {
        '42': { day_count: 1, days: [{ date: '2026-08-01', status: 'blocked' }] },
      },
    });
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