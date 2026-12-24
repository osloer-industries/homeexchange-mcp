import * as fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { OAuthRefreshError, refreshOAuthSession } from './oauth-refresh';
import { fetchRequestBody, fetchRequestUrl } from '../../../test-support/fetch-url';
import { sessionPathIn, withTempDirectory } from '../../../test-support/session-directory';

const CLIENT_ABC = 'client-abc';
const BEARER_NEW_ACCESS = 'Bearer new-access';
const REFRESH_NEW = 'new-refresh';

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
        token: 'Bearer old',
        userId: '9',
        cookies: [{ name: 'a', value: 'b', domain: '.homeexchange.com' }],
        oauth: {
          clientId: CLIENT_ABC,
          refreshToken: 'refresh-old',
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
        refresh_token: 'refresh-old',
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
});