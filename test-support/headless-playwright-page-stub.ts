import { vi } from 'vitest';
import { isAuthHomeExchangeLoginUrl } from '../src/adapters/browser/headless-login-steps';

function isTrustedAuthLoginNavigation(url: string): boolean {
  try {
    return isAuthHomeExchangeLoginUrl(new URL(url));
  } catch {
    return false;
  }
}

export function createHeadlessPlaywrightPageStub(options?: {
  onGoto?: (url: string) => void;
}): {
  on: () => undefined;
  goto: ReturnType<typeof vi.fn<(url: string) => Promise<void>>>;
  getByRole: (
    role: 'button' | 'link',
    roleOptions: { name: RegExp },
  ) => {
    first: () => {
      isVisible: () => Promise<boolean>;
      click: ReturnType<typeof vi.fn<() => Promise<void>>>;
    };
  };
  locator: () => {
    first: () => {
      waitFor: () => Promise<void>;
      fill: ReturnType<typeof vi.fn<() => Promise<void>>>;
      click: ReturnType<typeof vi.fn<() => Promise<void>>>;
    };
    count: () => Promise<number>;
  };
  waitForURL: ReturnType<typeof vi.fn<() => Promise<void>>>;
  waitForLoadState: ReturnType<typeof vi.fn<() => Promise<void>>>;
  getByText: () => {
    first: () => {
      isVisible: () => Promise<boolean>;
    };
  };
  url: () => string;
  title: () => Promise<string>;
  bodyTextSnippet: () => Promise<string>;
  addInitScript: ReturnType<typeof vi.fn<() => Promise<void>>>;
} {
  let currentUrl = 'https://www.homeexchange.com/';
  const authLoginUrl = 'https://auth.homeexchange.com/u/login/identifier?state=stub-state';
  return {
    on: () => undefined,
    goto: vi.fn<(url: string) => Promise<void>>().mockImplementation((url) => {
      options?.onGoto?.(url);
      if (isTrustedAuthLoginNavigation(url)) {
        currentUrl = url;
      }
      return Promise.resolve();
    }),
    getByRole: (role: 'button' | 'link', roleOptions: { name: RegExp }) => ({
      first: () => ({
        isVisible: () => Promise.resolve(
          (role === 'button' || role === 'link') && roleOptions.name.test('Sign in'),
        ),
        click: vi.fn<() => Promise<void>>().mockImplementation(async () => {
          currentUrl = authLoginUrl;
        }),
      }),
    }),
    locator: () => ({
      first: () => ({
        waitFor: () => Promise.resolve(),
        fill: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
        click: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
      }),
      count: () => Promise.resolve(0),
    }),
    waitForURL: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    waitForLoadState: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    getByText: () => ({
      first: () => ({
        isVisible: () => Promise.resolve(false),
      }),
    }),
    url: () => currentUrl,
    title: () => Promise.resolve('HomeExchange stub'),
    bodyTextSnippet: () => Promise.resolve('Sign in Sign up'),
    addInitScript: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  };
}