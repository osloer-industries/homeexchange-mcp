import * as fs from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { writeSessionJson } from '../browser/session-json';
import { sessionPathIn, withTempDirectory } from '../../../test-support/session-directory';
import { InvalidSessionError, api, invalidateSessionCache } from '../../api';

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

function response(body: string, status = 200): Response {
  return new Response(body, { status, statusText: status === 200 ? 'OK' : 'Error' });
}

describe('client session reload', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    invalidateSessionCache();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(response(JSON.stringify({ ok: true })));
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
      // Force a new mtime so loadSession() re-reads instead of returning the cached session.
      const touchedAt = Date.now() / 1000;
      fs.utimesSync(activeSessionPath, touchedAt, touchedAt + 1);

      const error: unknown = await api.get(USERS_ME_PATH).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(InvalidSessionError);
    });
  });
});