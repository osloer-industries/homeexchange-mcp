import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHeadlessPlaywrightPageStub } from '../../../test-support/headless-playwright-page-stub';
import { sessionPathIn, withTempDirectory } from '../../../test-support/session-directory';
import { HeadlessLoginError, loginFromEnvCredentials } from './headless-env-login';
import { readHeadlessLoginCredentials } from '../../env-credentials';
import type { SessionCaptureOptions } from './session-capture';

const { launchMock, captureSessionFromPageMock } = vi.hoisted(() => ({
  launchMock: vi.fn<() => Promise<{
    close: () => Promise<void>;
    isConnected: () => boolean;
    newContext: () => Promise<{
      newPage: () => Promise<Record<string, unknown>>;
      cookies: () => Promise<unknown[]>;
    }>;
  }>>(),
  captureSessionFromPageMock: vi.fn<
    (...args: [unknown, unknown, unknown, SessionCaptureOptions]) => Promise<void>
  >(),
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

const HEADLESS_ENV_TEMP_PREFIX = 'he-headless-env-';

describe('loginFromEnvCredentials', () => {
  beforeEach(() => {
    captureSessionFromPageMock.mockReset();
    captureSessionFromPageMock.mockResolvedValue(undefined);
  });
  it('requires env credentials and never logs secret values in errors', async () => {
    vi.mocked(readHeadlessLoginCredentials).mockReturnValue(undefined);
    await withTempDirectory(HEADLESS_ENV_TEMP_PREFIX, async (directory) => {
      const error: unknown = await loginFromEnvCredentials(sessionPathIn(directory)).catch((caught) => caught);
      expect(error).toBeInstanceOf(HeadlessLoginError);
      expect(String(error)).not.toContain('secret');
    });
  });

  it('delegates headless login through the Playwright headless page adapter', async () => {
    vi.mocked(readHeadlessLoginCredentials).mockReturnValue({
      email: 'user@example.com',
      password: 'secret',
    });
    captureSessionFromPageMock.mockImplementation(async (
      _browser: unknown,
      _context: unknown,
      _page: unknown,
      options: SessionCaptureOptions,
    ) => {
      if (options.headlessLogin) {
        await options.headlessLogin();
      }
    });

    const playwrightPage = createHeadlessPlaywrightPageStub();
    const close = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    launchMock.mockResolvedValue({
      close,
      isConnected: () => true,
      newContext: () => Promise.resolve({
        newPage: () => Promise.resolve(playwrightPage),
        cookies: () => Promise.resolve([]),
      }),
    });

    await withTempDirectory(HEADLESS_ENV_TEMP_PREFIX, async (directory) => {
      await loginFromEnvCredentials(sessionPathIn(directory));
      expect(captureSessionFromPageMock).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        expect.anything(),
        expect.objectContaining({ requireAuthenticatedSave: true }),
      );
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
        newPage: () => Promise.resolve(createHeadlessPlaywrightPageStub()),
        cookies: () => Promise.resolve([]),
      }),
    });

    await withTempDirectory(HEADLESS_ENV_TEMP_PREFIX, async (directory) => {
      await loginFromEnvCredentials(sessionPathIn(directory));
      expect(captureSessionFromPageMock).toHaveBeenCalledOnce();
      expect(close).toHaveBeenCalledOnce();
    });
  });
});