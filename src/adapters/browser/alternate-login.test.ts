import * as fs from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { withTempDirectory } from '../../../test-support/session-directory';

const { captureSessionFromPage, connectOverCdp, launchBrowser } = vi.hoisted(() => {
  const context = {
    cookies: () => Promise.resolve([]),
    pages: () => [],
    newPage: () => Promise.resolve({ goto: () => Promise.resolve(), on: () => undefined }),
  };
  const browser = {
    close: () => Promise.resolve(),
    isConnected: () => true,
    contexts: () => [context],
    newContext: () => Promise.resolve(context),
    on: () => undefined,
  };
  return {
    captureSessionFromPage: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    connectOverCdp: vi.fn<() => Promise<typeof browser>>().mockResolvedValue(browser),
    launchBrowser: vi.fn<() => Promise<typeof browser>>().mockResolvedValue(browser),
  };
});

vi.mock('./session-capture', () => ({ captureSessionFromPage }));
vi.mock('playwright', () => ({
  chromium: {
    connectOverCDP: connectOverCdp,
    launch: launchBrowser,
  },
}));

import { loginFromStorageState, loginOverCdp } from './alternate-login';

describe('alternate login flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('attaches over CDP without closing the browser in capture options', async () => {
    await loginOverCdp('http://127.0.0.1:9222', 'session.json');
    expect(connectOverCdp).toHaveBeenCalledWith('http://127.0.0.1:9222');
    expect(captureSessionFromPage).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ skipCloseOnSave: true, sessionPath: 'session.json' }),
    );
  });

  it('closes the launched browser when context creation fails', async () => {
    const close = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const browser = {
      close,
      isConnected: () => true,
      contexts: () => [],
      newContext: () => Promise.reject(new Error('invalid storage state')),
      on: () => undefined,
    };
    launchBrowser.mockResolvedValueOnce(browser);

    await withTempDirectory('he-alt-login-fail-', async (directory) => {
      const statePath = `${directory}/state.json`;
      fs.writeFileSync(statePath, JSON.stringify({ cookies: [], origins: [] }));
      await expect(loginFromStorageState(statePath, `${directory}/session.json`)).rejects.toThrow(
        'invalid storage state',
      );
      expect(close).toHaveBeenCalledTimes(1);
      expect(captureSessionFromPage).not.toHaveBeenCalled();
    });
  });

  it('imports storage state headlessly', async () => {
    await withTempDirectory('he-alt-login-', async (directory) => {
      const statePath = `${directory}/state.json`;
      fs.writeFileSync(statePath, JSON.stringify({ cookies: [], origins: [] }));
      await loginFromStorageState(statePath, `${directory}/session.json`);
      expect(launchBrowser).toHaveBeenCalledWith({ headless: true });
      expect(captureSessionFromPage).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        expect.anything(),
        expect.objectContaining({ storageImport: true }),
      );
    });
  });
});