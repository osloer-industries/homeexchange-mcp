import { describe, expect, it, vi } from 'vitest';

vi.mock('node:timers/promises', () => ({
  setTimeout: () => Promise.resolve(),
}));

const SAMPLE_EMAIL = 'user@example.com';
const AUTH_LOGIN_URL = 'https://auth.homeexchange.com/u/login';
const AUTH_LOGIN_PAGE_TITLE = 'Log in | HomeExchange Web';
const WWW_HOME_URL = 'https://www.homeexchange.com/';
import { createHeadlessLoginLocatorStub } from '../../../test-support/headless-login-locator-stub';
import {
  dismissCookieConsentModal,
  formatHeadlessLoginPageDiagnostics,
  HeadlessLoginError,
  type HeadlessLoginPage,
  isAuthHomeExchangeLoginUrl,
  LOGIN_PASSWORD_FIELD_SELECTOR,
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
    locator: () => createHeadlessLoginLocatorStub({
      count: 1,
      visibleCount: 1,
      fill,
      click,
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
    title: () => Promise.resolve(AUTH_LOGIN_PAGE_TITLE),
    bodyTextSnippet: () => Promise.resolve('Log in Email address'),
  };
}

type SignInClickMock = ReturnType<typeof vi.fn<() => Promise<void>>>;
type WaitForUrlMock = ReturnType<
  typeof vi.fn<(url: string | RegExp | ((url: URL) => boolean), options?: { timeout?: number }) => Promise<void>>
>;
function createRolePage(options: {
  roles: Record<string, { visible: boolean; click?: SignInClickMock }>;
  currentUrl?: string;
  waitForURL?: WaitForUrlMock;
  title?: string;
  bodySnippet?: string;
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
    locator: () => createHeadlessLoginLocatorStub({ count: 0, visibleCount: 0 }),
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
    title: () => Promise.resolve(options.title ?? 'HomeExchange - World\'s #1 Home Swapping Platform'),
    bodyTextSnippet: () => Promise.resolve(options.bodySnippet ?? 'Sign in Sign up for free'),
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
      title: () => Promise.resolve('HomeExchange'),
      bodyTextSnippet: () => Promise.resolve(''),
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

  it('does not open bare auth when Sign in never appears', async () => {
    let fakeNow = 0;
    const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => {
      fakeNow += 500;
      return fakeNow;
    });
    const page = createRolePage({
      roles: {
        'button:^ok$|accept|agree|decline|reject|continue': { visible: false },
        'link:log\\s*in|sign\\s*in': { visible: false },
        'button:log\\s*in|sign\\s*in': { visible: false },
      },
      currentUrl: WWW_HOME_URL,
      title: 'Let\'s confirm you are human',
      bodySnippet: 'Complete the security check before continuing.',
    });
    const error: unknown = await navigateToHomeExchangeAuthLogin(page).catch((caught) => caught);
    nowSpy.mockRestore();

    expect(error).toBeInstanceOf(HeadlessLoginError);
    expect(String(error)).toContain('Sign in control');
    expect(String(error)).toContain('confirm you are human');
    expect(String(error)).not.toContain('auth.homeexchange.com/u/login');
  });

  it('fails with diagnostics when Sign in does not reach auth', async () => {
    const buttonClick = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const page = createRolePage({
      roles: {
        'button:^ok$|accept|agree|decline|reject|continue': { visible: false },
        'link:log\\s*in|sign\\s*in': { visible: false },
        'button:log\\s*in|sign\\s*in': { visible: true, click: buttonClick },
      },
      currentUrl: WWW_HOME_URL,
      waitForURL: vi.fn<() => Promise<void>>().mockRejectedValue(new Error('timeout')),
      title: 'HomeExchange - World\'s #1 Home Swapping Platform',
      bodySnippet: 'Sign in Sign up for free',
    });

    const error: unknown = await navigateToHomeExchangeAuthLogin(page).catch((caught) => caught);
    expect(error).toBeInstanceOf(HeadlessLoginError);
    expect(String(error)).toContain('after clicking Sign in');
    expect(String(error)).toContain('page title');
    expect(buttonClick).toHaveBeenCalledOnce();
  });
});

describe('formatHeadlessLoginPageDiagnostics', () => {
  it('combines title and visible text for error messages', async () => {
    const page = createRolePage({
      roles: {},
      title: 'ERROR: The request could not be satisfied',
      bodySnippet: '403 ERROR Request blocked.',
    });
    await expect(formatHeadlessLoginPageDiagnostics(page)).resolves.toBe(
      'page title: ERROR: The request could not be satisfied; visible text: 403 ERROR Request blocked.',
    );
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
      locator: () => createHeadlessLoginLocatorStub({ count: 0, visibleCount: 0, fill, click }),
      waitForURL,
      waitForLoadState: () => Promise.resolve(),
      getByText: () => ({
        first: () => ({
          isVisible: () => Promise.resolve(false),
        }),
      }),
      url: () => currentUrl,
      title: () => Promise.resolve(AUTH_LOGIN_PAGE_TITLE),
      bodyTextSnippet: () => Promise.resolve('Log in'),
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

  it('reports page diagnostics when the email field never appears', async () => {
    const page: HeadlessLoginPage = {
      ...createRolePage({
        roles: {
          'button:^ok$|accept|agree|decline|reject|continue': { visible: false },
          'link:log\\s*in|sign\\s*in': { visible: true },
        },
        currentUrl: AUTH_LOGIN_URL,
        title: 'ERROR: The request could not be satisfied',
        bodySnippet: '403 ERROR Request blocked.',
      }),
      locator: () => createHeadlessLoginLocatorStub({ waitForFails: true }),
    };

    const error: unknown = await submitHeadlessHomeExchangeLogin(
      page,
      { email: SAMPLE_EMAIL, password: 'secret' },
    ).catch((caught) => caught);
    expect(error).toBeInstanceOf(HeadlessLoginError);
    expect(String(error)).toContain('email field');
    expect(String(error)).toContain('auth.homeexchange.com');
    expect(String(error)).toContain('403 ERROR');
    expect(String(error)).toContain('could not be satisfied');
  });

  it('clicks continue when Auth0 only exposes hidden password decoys on the email step', async () => {
    let visiblePasswordReady = false;
    const continueClick = vi.fn<() => Promise<void>>().mockImplementation(() => {
      visiblePasswordReady = true;
      return Promise.resolve();
    });
    const fill = vi.fn<(value: string) => Promise<void>>().mockResolvedValue(undefined);
    const page: HeadlessLoginPage = {
      ...createRolePage({
        roles: {
          'button:^ok$|accept|agree|decline|reject|continue': { visible: false },
          'link:log\\s*in|sign\\s*in': { visible: true },
        },
        currentUrl: AUTH_LOGIN_URL,
      }),
      locator: (selector: string) => {
        if (selector === LOGIN_PASSWORD_FIELD_SELECTOR) {
          return createHeadlessLoginLocatorStub({
            count: 1,
            visibleCount: () => (visiblePasswordReady ? 1 : 0),
            fill,
          });
        }
        return createHeadlessLoginLocatorStub({
          fill,
          click: selector.includes('submit') ? continueClick : vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
        });
      },
    };

    await submitHeadlessHomeExchangeLogin(page, { email: SAMPLE_EMAIL, password: 'secret' });
    expect(continueClick).toHaveBeenCalled();
    expect(fill).toHaveBeenCalledWith('secret');
  });

  it('reports page diagnostics when only hidden password decoys remain', async () => {
    const continueClick = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const page: HeadlessLoginPage = {
      ...createRolePage({
        roles: {
          'button:^ok$|accept|agree|decline|reject|continue': { visible: false },
          'link:log\\s*in|sign\\s*in': { visible: true },
        },
        currentUrl: AUTH_LOGIN_URL,
        title: AUTH_LOGIN_PAGE_TITLE,
        bodySnippet: 'Enter your password to continue',
      }),
      locator: (selector: string) => {
        if (selector === LOGIN_PASSWORD_FIELD_SELECTOR) {
          return createHeadlessLoginLocatorStub({
            count: 1,
            visibleCount: 0,
            waitForFails: true,
          });
        }
        return createHeadlessLoginLocatorStub({
          click: continueClick,
        });
      },
    };

    const error: unknown = await submitHeadlessHomeExchangeLogin(
      page,
      { email: SAMPLE_EMAIL, password: 'secret' },
    ).catch((caught) => caught);
    expect(error).toBeInstanceOf(HeadlessLoginError);
    expect(String(error)).toContain('password field');
    expect(String(error)).toContain('Enter your password');
    expect(continueClick).toHaveBeenCalled();
  });
});