import type { Page } from 'playwright';
import type { LoginPage, LoginRequest, LoginResponse } from '../../application/ports/browser';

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