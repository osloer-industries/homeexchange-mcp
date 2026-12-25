import { setTimeout as delay } from 'node:timers/promises';

export interface HeadlessLoginPage {
  getByRole(
    role: 'button' | 'link',
    options: { name: RegExp },
  ): {
    first(): { isVisible(): Promise<boolean>; click(): Promise<void> };
  };
  locator(selector: string): {
    first(): {
      waitFor(options?: { state?: string; timeout?: number }): Promise<void>;
      fill(value: string): Promise<void>;
      click(): Promise<void>;
    };
    count(): Promise<number>;
  };
  waitForURL(
    url: string | RegExp | ((url: URL) => boolean),
    options?: { timeout?: number },
  ): Promise<void>;
  waitForLoadState(state?: 'load' | 'domcontentloaded' | 'networkidle'): Promise<void>;
  getByText(text: RegExp): {
    first(): { isVisible(): Promise<boolean> };
  };
  url(): string;
  goto?(url: string, options?: { timeout?: number }): Promise<void>;
}

export class HeadlessLoginError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HeadlessLoginError';
  }
}

export const HOMEEXCHANGE_AUTH_LOGIN_ENTRY_URL = 'https://auth.homeexchange.com/u/login';

const COOKIE_CONSENT_BUTTON_NAME = /^ok$|accept|agree|decline|reject|continue/i;
const SIGN_IN_CONTROL_NAME = /log\s*in|sign\s*in/i;

const COOKIE_OVERLAY_SETTLE_MS = 500;
const SIGN_IN_NAVIGATION_TIMEOUT_MS = 15_000;
const LOGIN_FORM_TIMEOUT_MS = 20_000;

export function isAuthHomeExchangeLoginUrl(url: URL): boolean {
  return url.hostname.toLowerCase() === 'auth.homeexchange.com';
}

export async function dismissCookieConsentModal(page: HeadlessLoginPage): Promise<void> {
  const consentButton = page.getByRole('button', { name: COOKIE_CONSENT_BUTTON_NAME }).first();
  if (!(await consentButton.isVisible().catch(() => false))) {
    return;
  }
  await consentButton.click();
  await delay(COOKIE_OVERLAY_SETTLE_MS);
  if (await consentButton.isVisible().catch(() => false)) {
    await delay(COOKIE_OVERLAY_SETTLE_MS);
  }
}

async function clickVisibleSignInControl(page: HeadlessLoginPage): Promise<boolean> {
  const loginLink = page.getByRole('link', { name: SIGN_IN_CONTROL_NAME }).first();
  if (await loginLink.isVisible().catch(() => false)) {
    await loginLink.click();
    return true;
  }
  const loginButton = page.getByRole('button', { name: SIGN_IN_CONTROL_NAME }).first();
  if (await loginButton.isVisible().catch(() => false)) {
    await loginButton.click();
    return true;
  }
  return false;
}

export async function navigateToHomeExchangeAuthLogin(page: HeadlessLoginPage): Promise<void> {
  await dismissCookieConsentModal(page);

  if (isAuthHomeExchangeLoginUrl(new URL(page.url()))) {
    return;
  }

  const clickedSignIn = await clickVisibleSignInControl(page);
  if (clickedSignIn) {
    try {
      await page.waitForURL(isAuthHomeExchangeLoginUrl, { timeout: SIGN_IN_NAVIGATION_TIMEOUT_MS });
      return;
    } catch {
      // Fall back to the auth entry URL when the header control does not navigate.
    }
  }

  if (!page.goto) {
    throw new HeadlessLoginError(
      `Headless login could not open HomeExchange auth (current URL: ${page.url()}).`,
    );
  }

  await page.goto(HOMEEXCHANGE_AUTH_LOGIN_ENTRY_URL, { timeout: SIGN_IN_NAVIGATION_TIMEOUT_MS });

  if (!isAuthHomeExchangeLoginUrl(new URL(page.url()))) {
    throw new HeadlessLoginError(
      `Headless login could not reach HomeExchange auth (current URL: ${page.url()}). `
        + 'Dismiss cookie consent and ensure Sign in is available, or use interactive `npm run login`.',
    );
  }
}

async function waitForLoginEmailField(page: HeadlessLoginPage) {
  const emailField = page.locator('input[name="username"], input[name="email"], input[type="email"]').first();
  try {
    await emailField.waitFor({ state: 'visible', timeout: LOGIN_FORM_TIMEOUT_MS });
  } catch {
    throw new HeadlessLoginError(
      `Headless login could not find the email field (current URL: ${page.url()}). `
        + 'A cookie consent modal or network issue may be blocking the login form.',
    );
  }
  return emailField;
}

export async function submitHeadlessHomeExchangeLogin(
  page: HeadlessLoginPage,
  credentials: { email: string; password: string },
): Promise<void> {
  await navigateToHomeExchangeAuthLogin(page);

  const emailField = await waitForLoginEmailField(page);
  await emailField.fill(credentials.email);

  const continueButton = page.locator('button[type="submit"][name="action"], button[type="submit"]').first();
  if (await page.locator('input[name="password"], input[type="password"]').count() === 0) {
    await continueButton.click();
  }

  const passwordField = page.locator('input[name="password"], input[type="password"]').first();
  await passwordField.waitFor({ state: 'visible', timeout: LOGIN_FORM_TIMEOUT_MS });
  await passwordField.fill(credentials.password);
  await continueButton.click();

  await page.waitForLoadState('networkidle').catch(() => undefined);

  const blockedLocator = page.getByText(/captcha|two[- ]factor|2fa|verification code|multi-factor|mfa/i);
  if (await blockedLocator.first().isVisible().catch(() => false)) {
    throw new HeadlessLoginError(
      'Headless login requires manual approval (captcha or multi-factor authentication). Use interactive `npm run login` instead.',
    );
  }

  const invalidLocator = page.getByText(/wrong|invalid email|invalid password|incorrect password/i);
  if (await invalidLocator.first().isVisible().catch(() => false)) {
    throw new HeadlessLoginError('Headless login failed due to invalid credentials.');
  }
}