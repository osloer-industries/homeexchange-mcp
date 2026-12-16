import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionPathIn, withTempDirectory } from '../../../test-support/session-directory';
import { captureSessionFromPage } from './session-capture';

describe('captureSessionFromPage storage import', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not save when import times out without authentication', async () => {
    const page = {
      goto: () => Promise.resolve(),
      on: () => undefined,
    };
    const context = { cookies: () => Promise.resolve([]) };
    const browser = {
      close: () => Promise.resolve(),
      isConnected: () => true,
      newContext: () => Promise.reject(new Error('unused in this test')),
      on: () => undefined,
    };

    await withTempDirectory('he-storage-import-', async (directory) => {
      const pending = captureSessionFromPage(browser, context, page, {
        log: () => undefined,
        sessionPath: sessionPathIn(directory),
        storageImport: true,
      });

      await vi.advanceTimersByTimeAsync(60_500);

      await expect(pending).rejects.toThrow('not modified');
    });
  });
});