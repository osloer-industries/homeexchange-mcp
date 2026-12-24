import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createRecorderPage, getRequestSummary, getResponseSummary, record } from './record';
import { defaultRecordSessionPath } from './session';
import { createMockPlaywrightBrowser } from '../test-support/mock-playwright-browser';
import { sessionPathIn, withTempDirectory } from '../test-support/session-directory';

describe('record summaries', () => {
  it('keeps API paths but drops query strings and non-API hosts', () => {
    expect(getRequestSummary({
      headers: () => ({}), method: () => 'GET', postData: () => null, url: () => 'https://api.homeexchange.com/v1/search?member=private',
    })).toBe('GET /v1/search');
    expect(getRequestSummary({
      headers: () => ({}), method: () => 'GET', postData: () => null, url: () => 'https://www.homeexchange.com/profile/1',
    })).toBeNull();
    expect(getResponseSummary({
      request: () => ({ url: () => 'https://bff.homeexchange.com/api/me?token=secret' }), status: () => 200,
    })).toBe('200 /api/me');
  });

  it('adapts browser events to explicit recording callbacks', async () => {
    class RawPage {
      async goto(): Promise<void> {}
      on(_event: 'request', _listener: (request: { headers: () => Record<string, string>; method: () => string; postData: () => string | null; url: () => string }) => void): void;
      on(_event: 'response', _listener: (response: { request: () => { url: () => string }; status: () => number }) => void): void;
      on(_event: string, _listener: unknown): void {}
    }
    const page = await createRecorderPage({
      cookies: () => Promise.resolve([]),
      newPage: () => Promise.resolve(new RawPage()),
    });
    await page.goto('https://www.homeexchange.com');
    page.onRequest(() => undefined);
    page.onResponse(() => undefined);
    expect(page).toBeDefined();
  });
});

describe('record', () => {
  it('defaults to session.record.json instead of the login session path', () => {
    expect(defaultRecordSessionPath()).toMatch(/session\.record\.json$/);
    expect(defaultRecordSessionPath()).not.toMatch(/[^/]session\.json$/);
  });

  it('stores captured credentials locally without exposing them in logs', async () => {
    let requestListener: ((request: { headers: () => Record<string, string>; method: () => string; postData: () => string | null; url: () => string }) => void) | undefined;
    let responseListener: ((response: { request: () => { url: () => string }; status: () => number }) => void) | undefined;
    let disconnected: (() => void) | undefined;
    const close = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const page = {
      goto: vi.fn<(url: string) => Promise<void>>().mockImplementation(() => {
        requestListener?.({
          headers: () => ({ authorization: 'Bearer local-secret' }),
          method: () => 'POST',
          postData: () => null,
          url: () => 'https://api.homeexchange.com/api/users/123?member=private',
        });
        responseListener?.({
          request: () => ({ url: () => 'https://api.homeexchange.com/api/users/123?member=private' }),
          status: () => 201,
        });
        return Promise.resolve();
      }),
      onRequest: (listener: NonNullable<typeof requestListener>): void => { requestListener = listener; },
      onResponse: (listener: NonNullable<typeof responseListener>): void => { responseListener = listener; },
    };
    const context = {
      cookies: vi.fn<() => Promise<{ name: string }[]>>().mockResolvedValue([{ name: 'session' }]),
      newPage: (): Promise<never> => Promise.reject(new Error('createPage is injected')),
    };
    const browser = createMockPlaywrightBrowser(context, close, (listener) => {
      disconnected = listener;
    });
    const log = vi.fn<(message: string) => void>();

    await withTempDirectory('homeexchange-record-', async (directory) => {
      const sessionPath = sessionPathIn(directory).replace('session.json', 'session.record.json');
      await record({
        launchBrowser: () => Promise.resolve(browser),
        createPage: () => Promise.resolve(page),
        log,
        sessionPath,
        waitForCompletion: () => {
          disconnected?.();
          return Promise.resolve();
        },
      });

      expect(JSON.parse(fs.readFileSync(sessionPath, 'utf8'))).toEqual({
        cookies: [{ name: 'session' }],
        headers: { authorization: 'Bearer local-secret' },
        userId: '123',
      });
      expect(log.mock.calls.flat().join(' ')).not.toContain('local-secret');
      expect(log.mock.calls.flat().join(' ')).not.toContain('member=private');
      expect(close).toHaveBeenCalledOnce();
    });
  });

  it('ignores non-API traffic and does not close an already disconnected browser', async () => {
    let requestListener: ((request: { headers: () => Record<string, string>; method: () => string; postData: () => string | null; url: () => string }) => void) | undefined;
    let responseListener: ((response: { request: () => { url: () => string }; status: () => number }) => void) | undefined;
    const fireRecordedEvents = (): Promise<void> => {
      requestListener?.({ headers: () => ({}), method: () => 'GET', postData: () => null, url: () => 'https://example.com/ignore' });
      responseListener?.({ request: () => ({ url: () => 'https://example.com/ignore' }), status: () => 200 });
      return Promise.resolve();
    };
    const page = {
      goto: fireRecordedEvents,
      onRequest: (listener: NonNullable<typeof requestListener>): void => { requestListener = listener; },
      onResponse: (listener: NonNullable<typeof responseListener>): void => { responseListener = listener; },
    };
    const context = {
      cookies: (): Promise<unknown[]> => Promise.resolve([]),
      newPage: (): Promise<never> => Promise.reject(new Error('createPage is injected')),
    };
    const browser = {
      close: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
      isConnected: (): boolean => false,
      newContext: (): Promise<typeof context> => Promise.resolve(context),
      on: (): void => undefined,
    };

    await withTempDirectory('homeexchange-record-', async (directory) => {
      const sessionPath = path.join(directory, 'session.record.json');
      await record({
        launchBrowser: () => Promise.resolve(browser),
        createPage: () => Promise.resolve(page),
        sessionPath,
        waitForCompletion: () => Promise.resolve(),
      });
      expect(JSON.parse(fs.readFileSync(sessionPath, 'utf8'))).toEqual({
        cookies: [],
        headers: {},
        userId: null,
      });
      expect(browser.close).not.toHaveBeenCalled();
    });
  });
});