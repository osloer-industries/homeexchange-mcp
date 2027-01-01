import { chromium } from 'playwright';
import { readHeadlessLoginCredentials } from '../../env-credentials';
import {
  headlessChromiumLaunchOptions,
  headlessContextInit,
  installHeadlessStealthInitScript,
} from './headless-browser';
import { adaptPlaywrightBrowser, defaultSessionPath } from './interactive-session';
import { adaptPlaywrightHeadlessLoginPage, adaptPlaywrightLoginPage } from './playwright-login-page';
import { captureSessionFromPage } from './session-capture';
import { HeadlessLoginError, submitHeadlessHomeExchangeLogin } from './headless-login-steps';

export { HeadlessLoginError };

export async function loginFromEnvCredentials(sessionPath = defaultSessionPath()): Promise<void> {
  const credentials = readHeadlessLoginCredentials();
  if (!credentials) {
    throw new HeadlessLoginError(
      'HOMEEXCHANGE_EMAIL and HOMEEXCHANGE_PASSWORD must be set for headless login.',
    );
  }

  const launched = await chromium.launch(headlessChromiumLaunchOptions());
  const browser = adaptPlaywrightBrowser(launched);
  try {
    const playwrightContext = await launched.newContext(headlessContextInit());
    const playwrightPage = await playwrightContext.newPage();
    await installHeadlessStealthInitScript(playwrightPage);
    const cookieContext = { cookies: () => playwrightContext.cookies() };
    const loginPage = adaptPlaywrightLoginPage(playwrightPage);
    await captureSessionFromPage(browser, cookieContext, loginPage, {
      sessionPath,
      requireAuthenticatedSave: true,
      headlessLogin: () => submitHeadlessHomeExchangeLogin(
        adaptPlaywrightHeadlessLoginPage(playwrightPage),
        credentials,
      ),
      log: () => undefined,
    });
  } finally {
    if (launched.isConnected()) {
      await launched.close();
    }
  }
}