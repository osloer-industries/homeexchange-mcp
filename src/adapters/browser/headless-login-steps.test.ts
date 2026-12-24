import { describe, expect, it, vi } from 'vitest';
import {
  HeadlessLoginError,
  type HeadlessLoginPage,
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

describe('submitHeadlessHomeExchangeLogin', () => {
  it('rejects captcha and invalid credentials without echoing secrets', async () => {
    const credentials = { email: 'user@example.com', password: 'super-secret' };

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
});