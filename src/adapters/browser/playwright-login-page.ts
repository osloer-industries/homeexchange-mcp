import type { Page } from 'playwright';
import type { LoginPage, LoginRequest, LoginResponse } from '../../application/ports/browser';
import type { HeadlessLoginPage } from './headless-login-steps';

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

export function adaptPlaywrightHeadlessLoginPage(page: PlaywrightHeadlessLoginSource): HeadlessLoginPage {
  return {
    getByRole: (role, options) => page.getByRole(role, options),
    locator: (selector) => page.locator(selector),
    waitForURL: (url, options) => page.waitForURL(url, options),
    waitForLoadState: (state) => page.waitForLoadState(state),
    getByText: (text) => page.getByText(text),
    url: () => page.url(),
    goto: async (url, options) => {
      await page.goto(url, options);
    },
  };
}