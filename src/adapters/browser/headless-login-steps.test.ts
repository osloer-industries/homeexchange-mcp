import { describe, expect, it, vi } from 'vitest';

const SAMPLE_EMAIL = 'user@example.com';
const AUTH_LOGIN_URL = 'https://auth.homeexchange.com/u/login';
const WWW_HOME_URL = 'https://www.homeexchange.com/';
import {
  dismissCookieConsentModal,
  HeadlessLoginError,
  HOMEEXCHANGE_AUTH_LOGIN_ENTRY_URL,
  type HeadlessLoginPage,
  isAuthHomeExchangeLoginUrl,
  navigateToHomeExchangeAuthLogin,
  submitHeadlessHomeExchangeLogin,
} from './headless-login-steps';

function createPageStub(options: {
  blockedText: boolean;
  invalidCredentials: boolean;
  currentUrl?: string;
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
    url: () => options.currentUrl ?? AUTH_LOGIN_URL,
    goto: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  };
}

type SignInClickMock = ReturnType<typeof vi.fn<() => Promise<void>>>;
type WaitForUrlMock = ReturnType<
  typeof vi.fn<(url: string | RegExp | ((url: URL) => boolean), options?: { timeout?: number }) => Promise<void>>
>;
type GotoMock = ReturnType<typeof vi.fn<(url: string, options?: { timeout?: number }) => Promise<void>>>;

function createRolePage(options: {
  roles: Record<string, { visible: boolean; click?: SignInClickMock }>;
  currentUrl?: string;
  waitForURL?: WaitForUrlMock;
  goto?: GotoMock;
}): HeadlessLoginPage {
  const clickHandlers = new Map<string, SignInClickMock>();
  return {
    getByRole: (role: 'button' | 'link', roleOptions: { name: RegExp }) => ({
      first: () => {
        const key = `${role}:${roleOptions.name.source}`;
        const config = options.roles[key] ?? { visible: false };
        if (!clickHandlers.has(key)) {
          clickHandlers.set(key, config.click ?? vi.fn<() => Promise<void>>().mockResolvedValue(undefined));
        }
        const click = clickHandlers.get(key);
        if (!click) {
          throw new Error(`missing click handler for ${key}`);
        }
        return {
          isVisible: () => Promise.resolve(config.visible),
          click,
        };
      },
    }),
    locator: () => ({
      first: () => ({
        waitFor: () => Promise.resolve(),
        fill: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
        click: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
      }),
      count: () => Promise.resolve(0),
    }),
    waitForURL: options.waitForURL
      ?? vi.fn<(url: string | RegExp | ((url: URL) => boolean), urlOptions?: { timeout?: number }) => Promise<void>>()
        .mockResolvedValue(undefined),
    waitForLoadState: () => Promise.resolve(),
    getByText: () => ({
      first: () => ({
        isVisible: () => Promise.resolve(false),
      }),
    }),
    url: () => options.currentUrl ?? WWW_HOME_URL,
    goto: options.goto
      ?? vi.fn<(url: string, gotoOptions?: { timeout?: number }) => Promise<void>>().mockResolvedValue(undefined),
  };
}

describe('isAuthHomeExchangeLoginUrl', () => {
  it('accepts only the Auth0 hostname', () => {
    expect(isAuthHomeExchangeLoginUrl(new URL('https://auth.homeexchange.com/login'))).toBe(true);
    expect(isAuthHomeExchangeLoginUrl(new URL('https://evil.example.com/auth.homeexchange.com'))).toBe(false);
  });
});

describe('dismissCookieConsentModal', () => {
  it('clicks a visible cookie consent button and waits for the overlay', async () => {
    let visibleChecks = 0;
    const click = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const page: HeadlessLoginPage = {
      getByRole: (role, options) => {
        expect(role).toBe('button');
        expect(options.name.source).toContain('ok');
        return {
          first: () => ({
            isVisible: () => {
              visibleChecks += 1;
              return Promise.resolve(visibleChecks === 1);
            },
            click,
          }),
        };
      },
      locator: () => {
        throw new Error('unexpected locator');
      },
      waitForURL: () => Promise.resolve(),
      waitForLoadState: () => Promise.resolve(),
      getByText: () => ({
        first: () => ({
          isVisible: () => Promise.resolve(false),
        }),
      }),
      url: () => WWW_HOME_URL,
    };

    await dismissCookieConsentModal(page);

    expect(click).toHaveBeenCalledOnce();
    expect(visibleChecks).toBeGreaterThanOrEqual(2);
  });
});

describe('navigateToHomeExchangeAuthLogin', () => {
  it('dismisses cookies then clicks a Sign in button when no link is visible', async () => {
    const buttonClick = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const waitForURL = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const page = createRolePage({
      roles: {
        'button:^ok$|accept|agree|decline|reject|continue': { visible: true },
        'link:log\\s*in|sign\\s*in': { visible: false },
        'button:log\\s*in|sign\\s*in': { visible: true, click: buttonClick },
      },
      currentUrl: WWW_HOME_URL,
      waitForURL,
    });

    await navigateToHomeExchangeAuthLogin(page);

    expect(buttonClick).toHaveBeenCalledOnce();
    expect(waitForURL).toHaveBeenCalledOnce();
  });

  it('navigates directly to auth when header sign-in controls do not appear', async () => {
    const goto = vi
      .fn<(url: string) => Promise<void>>()
      .mockImplementation(() => {
        pageCurrentUrl = AUTH_LOGIN_URL;
        return Promise.resolve();
      });
    let pageCurrentUrl = WWW_HOME_URL;
    const page: HeadlessLoginPage = {
      ...createRolePage({
        roles: {
          'button:^ok$|accept|agree|decline|reject|continue': { visible: false },
          'link:log\\s*in|sign\\s*in': { visible: false },
          'button:log\\s*in|sign\\s*in': { visible: false },
        },
        waitForURL: vi.fn<() => Promise<void>>().mockRejectedValue(new Error('timeout')),
        goto,
      }),
      url: () => pageCurrentUrl,
    };

    await navigateToHomeExchangeAuthLogin(page);

    expect(goto).toHaveBeenCalledWith(HOMEEXCHANGE_AUTH_LOGIN_ENTRY_URL, { timeout: 15_000 });
  });

  it('fails fast when auth navigation is unavailable without a goto helper', async () => {
    const page = createRolePage({
      roles: {
        'button:^ok$|accept|agree|decline|reject|continue': { visible: false },
        'link:log\\s*in|sign\\s*in': { visible: false },
        'button:log\\s*in|sign\\s*in': { visible: false },
      },
      currentUrl: WWW_HOME_URL,
      waitForURL: vi.fn<() => Promise<void>>().mockRejectedValue(new Error('timeout')),
    });
    delete page.goto;

    const error: unknown = await navigateToHomeExchangeAuthLogin(page).catch((caught) => caught);
    expect(error).toBeInstanceOf(HeadlessLoginError);
    expect(String(error)).toContain(WWW_HOME_URL);
  });

  it('fails fast with the current URL when auth cannot be opened', async () => {
    const page = createRolePage({
      roles: {
        'button:^ok$|accept|agree|decline|reject|continue': { visible: false },
        'link:log\\s*in|sign\\s*in': { visible: false },
        'button:log\\s*in|sign\\s*in': { visible: false },
      },
      currentUrl: 'https://www.homeexchange.com/blocked',
      waitForURL: vi.fn<() => Promise<void>>().mockRejectedValue(new Error('timeout')),
      goto: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    });

    const error: unknown = await navigateToHomeExchangeAuthLogin(page).catch((caught) => caught);
    expect(error).toBeInstanceOf(HeadlessLoginError);
    expect(String(error)).toContain('https://www.homeexchange.com/blocked');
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
    let currentUrl = WWW_HOME_URL;
    const page: HeadlessLoginPage = {
      getByRole: (role, options) => ({
        first: () => ({
          isVisible: () => Promise.resolve(
            role === 'link' && options.name.test('sign in'),
          ),
          click: async () => {
            currentUrl = AUTH_LOGIN_URL;
            await click();
          },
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
      url: () => currentUrl,
      goto: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    };

    await submitHeadlessHomeExchangeLogin(page, { email: SAMPLE_EMAIL, password: 'secret' });

    expect(waitForURL).toHaveBeenCalled();
    const predicate = waitForURL.mock.calls[0]?.[0];
    expect(typeof predicate).toBe('function');
    if (typeof predicate !== 'function') throw new Error('expected URL predicate');
    expect(predicate(new URL(AUTH_LOGIN_URL))).toBe(true);
    expect(fill).toHaveBeenCalledWith(SAMPLE_EMAIL);
    expect(fill).toHaveBeenCalledWith('secret');
  });

  it('reports the current URL when the email field never appears', async () => {
    const page: HeadlessLoginPage = {
      ...createRolePage({
        roles: {
          'button:^ok$|accept|agree|decline|reject|continue': { visible: false },
          'link:log\\s*in|sign\\s*in': { visible: true },
        },
        currentUrl: AUTH_LOGIN_URL,
      }),
      locator: () => ({
        first: () => ({
          waitFor: () => Promise.reject(new Error('timeout')),
          fill: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
          click: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
        }),
        count: () => Promise.resolve(0),
      }),
    };

    const error: unknown = await submitHeadlessHomeExchangeLogin(
      page,
      { email: SAMPLE_EMAIL, password: 'secret' },
    ).catch((caught) => caught);
    expect(error).toBeInstanceOf(HeadlessLoginError);
    expect(String(error)).toContain('email field');
    expect(String(error)).toContain('auth.homeexchange.com');
  });
});