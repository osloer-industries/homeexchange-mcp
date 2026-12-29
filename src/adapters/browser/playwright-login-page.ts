import type { Page } from 'playwright';
import type { LoginPage, LoginRequest, LoginResponse } from '../../application/ports/browser';
import type { HeadlessLoginFieldHandle, HeadlessLoginLocator, HeadlessLoginPage } from './headless-login-steps';
import type { Locator } from 'playwright';

type PlaywrightHeadlessLoginSource = Pick<
  Page,
  'getByRole' | 'goto' | 'getByText' | 'locator' | 'url' | 'waitForLoadState' | 'waitForURL'
>;

export function adaptPlaywrightLoginPage(page: Page): LoginPage {
  return {
    goto: (url: string) => page.goto(url),
    on(event: 'request', listener: (request: LoginRequest) => void) {
      if (event !== 'request') return;
      page.on('request', (request) => {
        listener({
          headers: () => request.headers(),
          postData: () => request.postData(),
          url: () => request.url(),
        });
      });
    },
    onResponse(listener: (response: LoginResponse) => void) {
      page.on('response', (response) => {
        listener({
          json: () => response.json(),
          request: () => ({
            headers: () => response.request().headers(),
            postData: () => response.request().postData(),
            url: () => response.request().url(),
          }),
          url: () => response.url(),
        });
      });
    },
  };
}

type PlaywrightHeadlessLoginSourceWithDiagnostics = PlaywrightHeadlessLoginSource & {
  title(): Promise<string>;
  locator(selector: string): { innerText(): Promise<string> };
};

function adaptPlaywrightHeadlessLocator(locator: Locator): HeadlessLoginLocator {
  const fieldHandle = (): HeadlessLoginFieldHandle => ({
    waitFor: (options) => locator.first().waitFor(options),
    fill: (value) => locator.first().fill(value),
    click: () => locator.first().click(),
  });
  return {
    first: fieldHandle,
    count: () => locator.count(),
    filter: (options) => adaptPlaywrightHeadlessLocator(locator.filter(options)),
  };
}

export function adaptPlaywrightHeadlessLoginPage(
  page: PlaywrightHeadlessLoginSourceWithDiagnostics,
): HeadlessLoginPage {
  return {
    getByRole: (role, options) => page.getByRole(role, options),
    locator: (selector) => adaptPlaywrightHeadlessLocator(page.locator(selector)),
    waitForURL: (url, options) => page.waitForURL(url, options),
    waitForLoadState: (state) => page.waitForLoadState(state),
    getByText: (text) => page.getByText(text),
    url: () => page.url(),
    title: () => page.title(),
    bodyTextSnippet: async (maxLength = 240) => {
      const text = await page.locator('body').innerText();
      return text.length <= maxLength ? text : text.slice(0, maxLength);
    },
  };
}