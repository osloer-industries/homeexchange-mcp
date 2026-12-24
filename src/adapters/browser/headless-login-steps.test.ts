import { describe, expect, it, vi } from 'vitest';

const SAMPLE_EMAIL = 'user@example.com';
import {
  HeadlessLoginError,
  type HeadlessLoginPage,
  isAuthHomeExchangeLoginUrl,
  submitHeadlessHomeExchangeLogin,
} from './headless-login-steps';

function createPageStub(options: {
  blockedText: boolean;
  invalidCredentials: boolean;
}): HeadlessLoginPage {
  const fill = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const click = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  return {
    getByRole: () => ({
      first: () => ({
        isVisible: () => Promise.resolve(false),
        click,
      }),
    }),
    locator: () => ({
      first: () => ({
        waitFor: () => Promise.resolve(),
        fill,
        click,
      }),
      count: () => Promise.resolve(1),
    }),
    waitForURL: () => Promise.resolve(),
    waitForLoadState: () => Promise.resolve(),
    getByText: (pattern: RegExp) => ({
      first: () => ({
        isVisible: () => Promise.resolve(
          /captcha|two/i.test(pattern.source)
            ? options.blockedText
            : options.invalidCredentials,
        ),
      }),
    }),
  };
}

describe('isAuthHomeExchangeLoginUrl', () => {
  it('accepts only the Auth0 hostname', () => {
    expect(isAuthHomeExchangeLoginUrl(new URL('https://auth.homeexchange.com/login'))).toBe(true);
    expect(isAuthHomeExchangeLoginUrl(new URL('https://evil.example.com/auth.homeexchange.com'))).toBe(false);
  });
});

describe('submitHeadlessHomeExchangeLogin', () => {
  it('rejects captcha and invalid credentials without echoing secrets', async () => {
    const credentials = { email: SAMPLE_EMAIL, password: 'super-secret' };

    const blocked = await submitHeadlessHomeExchangeLogin(
      createPageStub({ blockedText: true, invalidCredentials: false }),
      credentials,
    ).catch((error: unknown) => error);
    expect(blocked).toBeInstanceOf(HeadlessLoginError);
    expect(String(blocked)).not.toContain(credentials.password);
    expect(String(blocked)).toContain('captcha');

    const invalid = await submitHeadlessHomeExchangeLogin(
      createPageStub({ blockedText: false, invalidCredentials: true }),
      credentials,
    ).catch((error: unknown) => error);
    expect(invalid).toBeInstanceOf(HeadlessLoginError);
    expect(String(invalid)).not.toContain(credentials.password);
    expect(String(invalid)).toContain('invalid credentials');
  });

  it('completes the login form when authentication succeeds', async () => {
    const waitForURL = vi.fn<(url: string | RegExp | ((url: URL) => boolean)) => Promise<void>>()
      .mockResolvedValue(undefined);
    const fill = vi.fn<(value: string) => Promise<void>>().mockResolvedValue(undefined);
    const click = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const page: HeadlessLoginPage = {
      getByRole: () => ({
        first: () => ({
          isVisible: () => Promise.resolve(true),
          click,
        }),
      }),
      locator: () => ({
        first: () => ({
          waitFor: () => Promise.resolve(),
          fill,
          click,
        }),
        count: () => Promise.resolve(0),
      }),
      waitForURL,
      waitForLoadState: () => Promise.resolve(),
      getByText: () => ({
        first: () => ({
          isVisible: () => Promise.resolve(false),
        }),
      }),
    };

    await submitHeadlessHomeExchangeLogin(page, { email: SAMPLE_EMAIL, password: 'secret' });

    expect(waitForURL).toHaveBeenCalled();
    const predicate = waitForURL.mock.calls[0]?.[0];
    expect(typeof predicate).toBe('function');
    if (typeof predicate !== 'function') throw new Error('expected URL predicate');
    expect(predicate(new URL('https://auth.homeexchange.com/u/login'))).toBe(true);
    expect(fill).toHaveBeenCalledWith(SAMPLE_EMAIL);
    expect(fill).toHaveBeenCalledWith('secret');
  });
});