import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONVERSATION_SEARCH_FIXTURE,
  CONVERSATION_STATS_FIXTURE,
  HOME_CALENDAR_BATCH_FIXTURE,
  MY_EXCHANGES_FIXTURE,
} from '../../test-support/account-tools.fixture';
import { accountTools, handleAccount } from './account';

const apiMock = vi.hoisted(() => ({
  get: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  post: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}));

vi.mock('../api', () => ({ api: apiMock }));

const SECRET_EMAIL = 'partner@example.test';

describe('account tools', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.get.mockResolvedValue({});
    apiMock.post.mockResolvedValue({});
  });

  it('registers four read-only account tools with annotations', () => {
    expect(accountTools.map((tool) => tool.name)).toEqual([
      'list_my_exchanges',
      'get_conversation_stats',
      'search_conversations',
      'get_home_calendars',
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

  it('rejects unknown account tools', async () => {
    await expect(handleAccount('missing', {})).rejects.toThrow('Unknown account tool');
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
});