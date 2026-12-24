import { chromium, type Browser as PlaywrightBrowser } from 'playwright';
import {
  type Browser,
  type LoginPage,
  type SessionCookie,
} from '../../application/ports/browser';
import { loadOptionalDotEnv } from '../../env';
import { resolveSessionPath } from '../../session';
import { adaptPlaywrightLoginPage } from './playwright-login-page';

loadOptionalDotEnv();

export function defaultSessionPath(): string {
  return resolveSessionPath();
}
export const interactiveViewport = { width: 1440, height: 900 } as const;

export function interactiveContextInit(): { viewport: typeof interactiveViewport } {
  return { viewport: interactiveViewport };
}

export function adaptPlaywrightBrowser(browser: PlaywrightBrowser): Browser<LoginPage, SessionCookie> {
  return {
    close: () => browser.close(),
    isConnected: () => browser.isConnected(),
    newContext: async (options) => {
      const context = await browser.newContext(options);
      return {
        cookies: () => context.cookies(),
        newPage: async () => adaptPlaywrightLoginPage(await context.newPage()),
      };
    },
    on: (event, listener) => {
      browser.on(event, listener);
    },
  };
}

export async function launchInteractiveBrowser(
  launch: () => Promise<PlaywrightBrowser> = () => chromium.launch({ headless: false }),
): Promise<Browser<LoginPage, SessionCookie>> {
  return adaptPlaywrightBrowser(await launch());
}