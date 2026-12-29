import { describe, expect, it, vi } from 'vitest';
import {
  accessTokenNeedsRefresh,
  proactivelyRefreshSessionIfNeeded,
  recoverSessionAfterAuthFailure,
} from './session-recovery';
import { HeadlessLoginError } from '../browser/headless-login-steps';
import { OAuthRefreshError, refreshOAuthSession } from './oauth-refresh';
import { loginFromEnvCredentials } from '../browser/headless-env-login';
import { readSessionFile, writeSessionFile } from '../../session';
import { sessionPathIn, withTempDirectory } from '../../../test-support/session-directory';

vi.mock('./oauth-refresh', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./oauth-refresh')>();
  return {
    ...actual,
    refreshOAuthSession: vi.fn<typeof refreshOAuthSession>(),
  };
});

vi.mock('../browser/headless-env-login', () => ({
  loginFromEnvCredentials: vi.fn<typeof loginFromEnvCredentials>(),
}));

vi.mock('../../env-credentials', () => ({
  readHeadlessLoginCredentials: vi.fn<typeof readHeadlessLoginCredentials>(),
}));

import { readHeadlessLoginCredentials } from '../../env-credentials';

const BEARER_OLD = 'Bearer old';
const BEARER_FRESH = 'Bearer fresh';
const OAUTH_REFRESH_FAILED = 'refresh failed';

function writeRefreshableSession(directory: string): string {
  const sessionPath = sessionPathIn(directory);
  writeSessionFile(sessionPath, {
    token: BEARER_OLD,
    userId: '1',
    cookies: [],
    oauth: { clientId: 'client', refreshToken: 'refresh' },
  });
  return sessionPath;
}

describe('accessTokenNeedsRefresh', () => {
  it('returns false when no expiry is known', () => {
    expect(accessTokenNeedsRefresh({
      token: null,
      userId: '1',
      cookies: [],
    })).toBe(false);
  });

  it('detects access tokens that expire within the refresh lead time', () => {
    const soon = Date.now() + 30_000;
    expect(accessTokenNeedsRefresh({
      token: BEARER_OLD,
      userId: '1',
      cookies: [],
      oauth: {
        clientId: 'client',
        refreshToken: 'refresh',
        accessTokenExpiresAt: soon,
      },
    })).toBe(true);

    const later = Date.now() + 120_000;
    expect(accessTokenNeedsRefresh({
      token: BEARER_OLD,
      userId: '1',
      cookies: [],
      oauth: {
        clientId: 'client',
        refreshToken: 'refresh',
        accessTokenExpiresAt: later,
      },
    })).toBe(false);
  });
});

describe('proactivelyRefreshSessionIfNeeded', () => {
  it('skips refresh when OAuth metadata is missing or the token is still valid', async () => {
    const onUpdated = vi.fn<() => void>();
    await proactivelyRefreshSessionIfNeeded('/missing', {
      token: 'Bearer plain',
      userId: '1',
      cookies: [],
    }, onUpdated);
    expect(refreshOAuthSession).not.toHaveBeenCalled();
    expect(onUpdated).not.toHaveBeenCalled();

    vi.mocked(refreshOAuthSession).mockClear();
    const later = Date.now() + 120_000;
    await proactivelyRefreshSessionIfNeeded('/path', {
      token: BEARER_OLD,
      userId: '1',
      cookies: [],
      oauth: {
        clientId: 'client',
        refreshToken: 'refresh',
        accessTokenExpiresAt: later,
      },
    }, onUpdated);
    expect(refreshOAuthSession).not.toHaveBeenCalled();
  });

  it('refreshes and notifies when the access token is near expiry', async () => {
    const onUpdated = vi.fn<() => void>();
    vi.mocked(refreshOAuthSession).mockResolvedValue({
      token: BEARER_FRESH,
      userId: '1',
      cookies: [],
      oauth: { clientId: 'client', refreshToken: 'refresh' },
    });

    await proactivelyRefreshSessionIfNeeded('/path', {
      token: BEARER_OLD,
      userId: '1',
      cookies: [],
      oauth: {
        clientId: 'client',
        refreshToken: 'refresh',
        accessTokenExpiresAt: Date.now() + 10_000,
      },
    }, onUpdated);

    expect(refreshOAuthSession).toHaveBeenCalled();
    expect(onUpdated).toHaveBeenCalled();
  });
});

describe('recoverSessionAfterAuthFailure', () => {
  it('returns true when OAuth refresh succeeds', async () => {
    vi.mocked(refreshOAuthSession).mockImplementation((sessionPath, session) => {
      const updated = { ...session, token: BEARER_FRESH };
      writeSessionFile(sessionPath, updated);
      return Promise.resolve(updated);
    });

    await withTempDirectory('he-recovery-', async (directory) => {
      const sessionPath = writeRefreshableSession(directory);
      const recovered = await recoverSessionAfterAuthFailure(sessionPath, () => undefined);
      expect(recovered).toBe(true);
      expect(readSessionFile(sessionPath).token).toBe(BEARER_FRESH);
    });
  });

  it('falls back to env login once when refresh fails and credentials exist', async () => {
    vi.mocked(refreshOAuthSession).mockRejectedValue(new OAuthRefreshError(OAUTH_REFRESH_FAILED));
    vi.mocked(readHeadlessLoginCredentials).mockReturnValue({
      email: 'user@example.com',
      password: 'secret',
    });
    vi.mocked(loginFromEnvCredentials).mockResolvedValue(undefined);

    await withTempDirectory('he-recovery-env-', async (directory) => {
      const sessionPath = writeRefreshableSession(directory);
      const recovered = await recoverSessionAfterAuthFailure(sessionPath, () => undefined);
      expect(recovered).toBe(true);
      expect(loginFromEnvCredentials).toHaveBeenCalledWith(sessionPath);
    });
  });

  it('returns false when the session file cannot be read', async () => {
    const recovered = await recoverSessionAfterAuthFailure('/does-not-exist/session.json', () => undefined);
    expect(recovered).toBe(false);
  });

  it('returns false when refresh and env credentials are unavailable', async () => {
    vi.mocked(refreshOAuthSession).mockRejectedValue(new OAuthRefreshError(OAUTH_REFRESH_FAILED));
    vi.mocked(readHeadlessLoginCredentials).mockReturnValue(undefined);

    await withTempDirectory('he-recovery-none-', async (directory) => {
      const sessionPath = writeRefreshableSession(directory);
      const recovered = await recoverSessionAfterAuthFailure(sessionPath, () => undefined);
      expect(recovered).toBe(false);
    });
  });

  it('rethrows unexpected refresh failures and maps headless login errors to false', async () => {
    vi.mocked(refreshOAuthSession).mockRejectedValue(new Error('network down'));
    await withTempDirectory('he-recovery-throw-', async (directory) => {
      const sessionPath = writeRefreshableSession(directory);
      await expect(recoverSessionAfterAuthFailure(sessionPath, () => undefined)).rejects.toThrow('network down');
    });

    vi.mocked(refreshOAuthSession).mockRejectedValue(new OAuthRefreshError(OAUTH_REFRESH_FAILED));
    vi.mocked(readHeadlessLoginCredentials).mockReturnValue({ email: 'a@b.com', password: 'x' });
    vi.mocked(loginFromEnvCredentials).mockRejectedValue(new HeadlessLoginError('captcha'));

    await withTempDirectory('he-recovery-headless-', async (directory) => {
      const sessionPath = writeRefreshableSession(directory);
      const recovered = await recoverSessionAfterAuthFailure(sessionPath, () => undefined);
      expect(recovered).toBe(false);
    });
  });
});