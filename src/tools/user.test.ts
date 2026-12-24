import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleUser, userTools } from './user';

const apiMock = vi.hoisted(() => ({
  get: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}));

vi.mock('../api', () => ({ api: apiMock }));

describe('user tools', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.get.mockResolvedValue({ ok: true });
  });

  it('defines all user tools with a required user ID', () => {
    expect(userTools.map((tool) => tool.name)).toEqual([
      'get_user_profile',
      'get_user_achievements',
      'get_user_ratings',
      'get_user_response_time',
    ]);
    for (const tool of userTools) {
      expect(tool.inputSchema.required).toEqual(['user_id']);
    }
  });

  it.each([
    ['get_user_achievements', '/v1/achievement/123'],
    ['get_user_ratings', '/v1/ratings/123'],
  ])('routes %s to %s', async (name, endpoint) => {
    await expect(handleUser(name, { user_id: '123' })).resolves.toEqual({ ok: true });
    expect(apiMock.get).toHaveBeenCalledWith(endpoint);
  });

  it('enriches get_user_profile with response time when available', async () => {
    apiMock.get.mockImplementation((...callArgs: unknown[]) => {
      const endpoint = callArgs[0];
      if (endpoint === '/v1/users/123') return Promise.resolve({ id: 123, name: 'Member' });
      if (endpoint === '/v1/users/123/response/time') {
        return Promise.resolve({ response_time: 4, is_new_user: false });
      }
      return Promise.resolve({});
    });
    await expect(handleUser('get_user_profile', { user_id: '123' })).resolves.toEqual({
      id: 123,
      name: 'Member',
      response_time: 4,
      is_new_user: false,
    });
  });

  it('degrades gracefully when response time is unavailable', async () => {
    apiMock.get.mockImplementation((...callArgs: unknown[]) => {
      const endpoint = callArgs[0];
      if (endpoint === '/v1/users/123') return Promise.resolve({ id: 123 });
      return Promise.reject(new Error('not found'));
    });
    await expect(handleUser('get_user_profile', { user_id: '123' })).resolves.toEqual({ id: 123 });
    await expect(handleUser('get_user_response_time', { user_id: '123' })).resolves.toEqual({
      response_time: null,
      is_new_user: null,
    });
  });

  it('rejects unknown user tools', async () => {
    await expect(handleUser('unknown', {})).rejects.toThrow('Unknown user tool: unknown');
  });
});
