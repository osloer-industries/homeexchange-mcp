import * as fs from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { writeSessionJson } from '../browser/session-json';
import { fetchRequestUrl } from '../../../test-support/fetch-url';
import { sessionPathIn, withTempDirectory } from '../../../test-support/session-directory';
import { InvalidSessionError, api, invalidateSessionCache } from '../../api';
import { isHomeExchangeApiUrl } from '../../security';

const { fetchMock } = vi.hoisted(() => ({
  fetchMock: vi.fn<typeof fetch>(),
}));

let activeSessionPath = '';

vi.mock('../../session', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../session')>();
  return {
    ...actual,
    resolveSessionPath: () => activeSessionPath,
    subscribeSessionFileUpdates: () => () => undefined,
  };
});

vi.stubGlobal('fetch', fetchMock);

const USERS_ME_PATH = '/v1/users/123';

function isApiHomeExchangeRequest(input: Parameters<typeof fetch>[0]): boolean {
  try {
    return isHomeExchangeApiUrl(new URL(fetchRequestUrl(input)));
  } catch {
    return false;
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, statusText: status === 200 ? 'OK' : 'Error' });
}

function textResponse(body: string, status = 200): Response {
  return new Response(body, { status, statusText: status === 200 ? 'OK' : 'Error' });
}

describe('client session handling', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    invalidateSessionCache();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }));
  });

  it('re-reads the session file when it changes instead of keeping stale cache after parse failure', async () => {
    await withTempDirectory('he-session-reload-', async (directory) => {
      activeSessionPath = sessionPathIn(directory);
      writeSessionJson(activeSessionPath, {
        token: 'Bearer one',
        userId: '1',
        cookies: [{ name: 'a', value: 'b', domain: '.homeexchange.com' }],
      });

      await expect(api.get(USERS_ME_PATH)).resolves.toEqual({ ok: true });

      fs.writeFileSync(activeSessionPath, '{ not valid json', 'utf8');
      const touchedAt = Date.now() / 1000;
      fs.utimesSync(activeSessionPath, touchedAt, touchedAt + 1);

      const error: unknown = await api.get(USERS_ME_PATH).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(InvalidSessionError);
    });
  });

  it('refreshes OAuth tokens and retries the API call after a 401', async () => {
    await withTempDirectory('he-auth-recovery-', async (directory) => {
      activeSessionPath = sessionPathIn(directory);
      writeSessionJson(activeSessionPath, {
        token: 'Bearer stale',
        userId: '123',
        cookies: [{ name: 'trusted', value: 'yes', domain: '.homeexchange.com' }],
        oauth: {
          clientId: 'client-abc',
          refreshToken: 'refresh-token',
        },
      });

      fetchMock.mockImplementation((input, init) => {
        const url = fetchRequestUrl(input);
        if (url.includes('auth.homeexchange.com/oauth/token')) {
          return Promise.resolve(jsonResponse({
            access_token: 'fresh-access',
            refresh_token: 'refresh-token',
            expires_in: 3600,
            token_type: 'Bearer',
          }));
        }
        if (isApiHomeExchangeRequest(input)) {
          const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
          if (headers.get('authorization') === 'Bearer fresh-access') {
            return Promise.resolve(jsonResponse({ ok: true }));
          }
          return Promise.resolve(textResponse('unauthorized', 401));
        }
        return Promise.resolve(textResponse('{}', 404));
      });

      await expect(api.get(USERS_ME_PATH)).resolves.toEqual({ ok: true });
      const apiCalls = fetchMock.mock.calls.filter(([requestUrl]) => isApiHomeExchangeRequest(requestUrl));
      expect(apiCalls).toHaveLength(2);
    });
  });
});