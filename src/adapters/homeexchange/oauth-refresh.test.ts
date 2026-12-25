import * as fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as homeexchangeAuth from '../../domain/homeexchange-auth';
import { OAuthRefreshError, refreshOAuthSession } from './oauth-refresh';
import { fetchRequestBody, fetchRequestUrl } from '../../../test-support/fetch-url';
import { sessionPathIn, withTempDirectory } from '../../../test-support/session-directory';

const CLIENT_ABC = 'client-abc';
const BEARER_NEW_ACCESS = 'Bearer new-access';
const BEARER_OLD = 'Bearer old';
const REFRESH_NEW = 'new-refresh';
const REFRESH_OLD = 'refresh-old';

describe('refreshOAuthSession', () => {
  it('refreshes tokens via Auth0 and rewrites session.json without logging secrets', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: 'new-access',
          refresh_token: REFRESH_NEW,
          expires_in: 120,
          token_type: 'Bearer',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    await withTempDirectory('he-oauth-refresh-', async (directory) => {
      const sessionPath = sessionPathIn(directory);
      const initial = {
        token: BEARER_OLD,
        userId: '9',
        cookies: [{ name: 'a', value: 'b', domain: '.homeexchange.com' }],
        oauth: {
          clientId: CLIENT_ABC,
          refreshToken: REFRESH_OLD,
        },
      };
      fs.writeFileSync(sessionPath, `${JSON.stringify(initial)}\n`, 'utf8');

      const updated = await refreshOAuthSession(sessionPath, initial, fetchMock);
      expect(updated.token).toBe(BEARER_NEW_ACCESS);
      expect(updated.oauth?.refreshToken).toBe(REFRESH_NEW);
      expect(updated.oauth?.accessTokenExpiresAt).toBeTypeOf('number');

      const persisted: unknown = JSON.parse(fs.readFileSync(sessionPath, 'utf8'));
      expect(persisted).toMatchObject({
        token: BEARER_NEW_ACCESS,
        oauth: {
          clientId: CLIENT_ABC,
          refreshToken: REFRESH_NEW,
        },
      });
      const serialized = JSON.stringify(persisted);
      expect(serialized).not.toContain('HOMEEXCHANGE_PASSWORD');
      expect(serialized).not.toContain('secret-password');

      const firstCall = fetchMock.mock.calls[0];
      if (!firstCall) throw new Error('expected OAuth refresh fetch call');
      const [url, init] = firstCall;
      expect(fetchRequestUrl(url)).toBe('https://auth.homeexchange.com/oauth/token');
      const parsedBody: unknown = JSON.parse(fetchRequestBody(init));
      expect(parsedBody).toEqual({
        grant_type: 'refresh_token',
        client_id: CLIENT_ABC,
        refresh_token: REFRESH_OLD,
      });
    });
  });

  it('fails clearly when refresh credentials are missing', async () => {
    await withTempDirectory('he-oauth-missing-', async (directory) => {
      await expect(
        refreshOAuthSession(sessionPathIn(directory), { token: null, userId: null, cookies: [] }),
      ).rejects.toBeInstanceOf(OAuthRefreshError);
    });
  });

  it('rejects outbound refresh when the token URL is not trusted', async () => {
    const isTrustedSpy = vi.spyOn(homeexchangeAuth, 'isHomeExchangeOAuthTokenUrl').mockReturnValue(false);
    const fetchMock = vi.fn<typeof fetch>();

    await withTempDirectory('he-oauth-untrusted-url-', async (directory) => {
      await expect(
        refreshOAuthSession(
          sessionPathIn(directory),
          {
            token: BEARER_OLD,
            userId: '1',
            cookies: [],
            oauth: { clientId: CLIENT_ABC, refreshToken: REFRESH_OLD },
          },
          fetchMock,
        ),
      ).rejects.toMatchObject({ name: 'OAuthRefreshError', message: /untrusted URL/i });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    isTrustedSpy.mockRestore();
  });

  it('reports network, HTTP, and payload failures without leaking secrets', async () => {
    const baseSession = {
      token: BEARER_OLD,
      userId: '9',
      cookies: [{ name: 'a', value: 'b', domain: '.homeexchange.com' }],
      oauth: {
        clientId: CLIENT_ABC,
        refreshToken: REFRESH_OLD,
      },
    };

    await withTempDirectory('he-oauth-errors-', async (directory) => {
      const sessionPath = sessionPathIn(directory);

      const networkFetch = vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'));
      await expect(refreshOAuthSession(sessionPath, baseSession, networkFetch)).rejects.toMatchObject({
        name: 'OAuthRefreshError',
        message: /request failed/i,
      });

      const nonJsonFetch = vi.fn<typeof fetch>().mockResolvedValue(
        new Response('not-json', { status: 200, headers: { 'content-type': 'text/plain' } }),
      );
      await expect(refreshOAuthSession(sessionPath, baseSession, nonJsonFetch)).rejects.toMatchObject({
        name: 'OAuthRefreshError',
        message: /non-JSON/i,
      });

      const rejectedFetch = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ error: 'invalid_grant' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        }),
      );
      const rejected: unknown = await refreshOAuthSession(sessionPath, baseSession, rejectedFetch).catch(
        (caught: unknown) => caught,
      );
      expect(rejected).toBeInstanceOf(OAuthRefreshError);
      expect(String(rejected)).not.toContain(REFRESH_OLD);

      const unexpectedPayloadFetch = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ access_token: '' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
      await expect(refreshOAuthSession(sessionPath, baseSession, unexpectedPayloadFetch)).rejects.toMatchObject({
        name: 'OAuthRefreshError',
        message: /unexpected payload/i,
      });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });
});