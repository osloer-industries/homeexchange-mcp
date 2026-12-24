import { describe, expect, it, vi } from 'vitest';
import { sessionPathIn, withTempDirectory } from '../../../test-support/session-directory';
import { HeadlessLoginError, loginFromEnvCredentials } from './headless-env-login';
import { readHeadlessLoginCredentials } from '../../env-credentials';

const { launchMock, captureSessionFromPageMock } = vi.hoisted(() => ({
  launchMock: vi.fn<() => Promise<{
    close: () => Promise<void>;
    isConnected: () => boolean;
    newContext: () => Promise<{
      newPage: () => Promise<{ on: () => void; goto: () => Promise<void> }>;
      cookies: () => Promise<unknown[]>;
    }>;
  }>>(),
  captureSessionFromPageMock: vi.fn<() => Promise<void>>(),
}));

vi.mock('playwright', () => ({
  chromium: {
    launch: launchMock,
  },
}));

vi.mock('./session-capture', () => ({
  captureSessionFromPage: captureSessionFromPageMock,
}));

vi.mock('../../env-credentials', () => ({
  readHeadlessLoginCredentials: vi.fn<typeof readHeadlessLoginCredentials>(),
}));

describe('loginFromEnvCredentials', () => {
  it('requires env credentials and never logs secret values in errors', async () => {
    vi.mocked(readHeadlessLoginCredentials).mockReturnValue(undefined);
    await withTempDirectory('he-headless-env-', async (directory) => {
      const error: unknown = await loginFromEnvCredentials(sessionPathIn(directory)).catch((caught) => caught);
      expect(error).toBeInstanceOf(HeadlessLoginError);
      expect(String(error)).not.toContain('secret');
    });
  });

  it('launches headless capture when credentials are available', async () => {
    vi.mocked(readHeadlessLoginCredentials).mockReturnValue({
      email: 'user@example.com',
      password: 'secret',
    });
    const close = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    launchMock.mockResolvedValue({
      close,
      isConnected: () => true,
      newContext: () => Promise.resolve({
        newPage: () => Promise.resolve({ on: () => undefined, goto: () => Promise.resolve() }),
        cookies: () => Promise.resolve([]),
      }),
    });

    await withTempDirectory('he-headless-env-', async (directory) => {
      await loginFromEnvCredentials(sessionPathIn(directory));
      expect(captureSessionFromPageMock).toHaveBeenCalledOnce();
      expect(close).toHaveBeenCalledOnce();
    });
  });
});