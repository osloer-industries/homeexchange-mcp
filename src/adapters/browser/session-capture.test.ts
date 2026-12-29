import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionPathIn, withTempDirectory } from '../../../test-support/session-directory';
import { captureSessionFromPage } from './session-capture';

function createCaptureTestFixtures(options?: {
  headlessLogin?: () => Promise<void>;
  onDisconnected?: (listener: () => void) => void;
}) {
  const page = {
    goto: () => Promise.resolve(),
    on: () => undefined,
  };
  const context = { cookies: () => Promise.resolve([]) };
  const browser = {
    close: () => Promise.resolve(),
    isConnected: () => true,
    newContext: () => Promise.reject(new Error('unused in this test')),
    on: (_event: 'disconnected', listener: () => void) => {
      options?.onDisconnected?.(listener);
    },
  };
  return { browser, context, page };
}

function writeExistingSession(sessionPath: string, token: string): void {
  fs.writeFileSync(sessionPath, JSON.stringify({
    token,
    cookies: [{ name: 'a', value: 'b', domain: '.homeexchange.com' }],
    userId: '9',
  }), { mode: 0o600 });
}

describe('captureSessionFromPage storage import', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not save when import times out without authentication', async () => {
    const { browser, context, page } = createCaptureTestFixtures();

    await withTempDirectory('he-storage-import-', async (directory) => {
      const sessionPath = sessionPathIn(directory);
      writeExistingSession(sessionPath, 'Bearer keep-me');

      const pending = captureSessionFromPage(browser, context, page, {
        log: () => undefined,
        requireAuthenticatedSave: true,
        sessionPath,
        storageImport: true,
      });

      await vi.advanceTimersByTimeAsync(60_500);

      await expect(pending).rejects.toThrow('not modified');
      expect(JSON.parse(fs.readFileSync(sessionPath, 'utf8')).token).toBe('Bearer keep-me');
    });
  });

  it('does not overwrite session.json when headless login fails and the browser disconnects', async () => {
    let disconnected: (() => void) | undefined;
    const headlessLogin = vi.fn<() => Promise<void>>().mockRejectedValue(new Error('login step failed'));
    const { browser, context, page } = createCaptureTestFixtures({
      onDisconnected: (listener) => {
        disconnected = listener;
      },
    });

    await withTempDirectory('he-headless-fail-', async (directory) => {
      const sessionPath = sessionPathIn(directory);
      writeExistingSession(sessionPath, 'Bearer existing');

      await expect(captureSessionFromPage(browser, context, page, {
        log: () => undefined,
        requireAuthenticatedSave: true,
        sessionPath,
        headlessLogin,
      })).rejects.toThrow('login step failed');

      disconnected?.();

      expect(JSON.parse(fs.readFileSync(sessionPath, 'utf8')).token).toBe('Bearer existing');
    });
  });
});