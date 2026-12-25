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
  getByRole: () => {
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
} {
  let currentUrl = 'https://www.homeexchange.com/';
  return {
    on: () => undefined,
    goto: vi.fn<(url: string) => Promise<void>>().mockImplementation((url) => {
      options?.onGoto?.(url);
      if (isTrustedAuthLoginNavigation(url)) {
        currentUrl = url;
      }
      return Promise.resolve();
    }),
    getByRole: () => ({
      first: () => ({
        isVisible: () => Promise.resolve(false),
        click: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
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
  };
}