import { setTimeout as delay } from 'node:timers/promises';

export interface HeadlessLoginPage {
  getByRole(
    role: 'button' | 'link',
    options: { name: RegExp },
  ): {
    first(): { isVisible(): Promise<boolean>; click(): Promise<void> };
  };
  locator(selector: string): HeadlessLoginLocator;
  waitForURL(
    url: string | RegExp | ((url: URL) => boolean),
    options?: { timeout?: number },
  ): Promise<void>;
  waitForLoadState(state?: 'load' | 'domcontentloaded' | 'networkidle'): Promise<void>;
  getByText(text: RegExp): {
    first(): { isVisible(): Promise<boolean> };
  };
  url(): string;
  title(): Promise<string>;
  bodyTextSnippet(maxLength?: number): Promise<string>;
}

export type HeadlessLoginFieldHandle = {
  waitFor(options?: { state?: 'attached' | 'detached' | 'hidden' | 'visible'; timeout?: number }): Promise<void>;
  fill(value: string): Promise<void>;
  click(): Promise<void>;
};

export type HeadlessLoginLocator = {
  first(): HeadlessLoginFieldHandle;
  count(): Promise<number>;
  filter(options: { visible: boolean }): HeadlessLoginLocator;
};

export class HeadlessLoginError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HeadlessLoginError';
  }
}

const COOKIE_CONSENT_BUTTON_NAME = /^ok$|accept|agree|decline|reject|continue/i;
const SIGN_IN_CONTROL_NAME = /log\s*in|sign\s*in/i;
const LOGIN_EMAIL_FIELD_SELECTOR =
  'input#username, input[name="username"], input[name="email"], input[type="email"]';
export const LOGIN_PASSWORD_FIELD_SELECTOR =
  'input#password, input[name="password"], input[type="password"]';
const LOGIN_SUBMIT_BUTTON_SELECTOR =
  'button[type="submit"][name="action"], button[type="submit"]';

const COOKIE_OVERLAY_SETTLE_MS = 500;
const SIGN_IN_READY_TIMEOUT_MS = 15_000;
const SIGN_IN_NAVIGATION_TIMEOUT_MS = 20_000;
const LOGIN_FORM_TIMEOUT_MS = 20_000;
const DIAGNOSTIC_SNIPPET_MAX_LENGTH = 240;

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

async function isSignInControlVisible(page: HeadlessLoginPage): Promise<boolean> {
  const loginLink = page.getByRole('link', { name: SIGN_IN_CONTROL_NAME }).first();
  if (await loginLink.isVisible().catch(() => false)) {
    return true;
  }
  const loginButton = page.getByRole('button', { name: SIGN_IN_CONTROL_NAME }).first();
  return loginButton.isVisible().catch(() => false);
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

async function waitForSignInControl(
  page: HeadlessLoginPage,
  startedAt = Date.now(),
): Promise<void> {
  if (await isSignInControlVisible(page)) {
    return;
  }
  if (Date.now() - startedAt >= SIGN_IN_READY_TIMEOUT_MS) {
    return;
  }
  await delay(250);
  return waitForSignInControl(page, startedAt);
}

export async function formatHeadlessLoginPageDiagnostics(page: HeadlessLoginPage): Promise<string> {
  const title = (await page.title().catch(() => '')).trim() || '(no title)';
  const snippet = normalizeDiagnosticSnippet(
    await page.bodyTextSnippet(DIAGNOSTIC_SNIPPET_MAX_LENGTH).catch(() => ''),
  );
  return `page title: ${title}; visible text: ${snippet || '(empty)'}`;
}

function normalizeDiagnosticSnippet(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

async function throwHeadlessAuthNavigationError(
  page: HeadlessLoginPage,
  reason: string,
): Promise<never> {
  const diagnostics = await formatHeadlessLoginPageDiagnostics(page);
  throw new HeadlessLoginError(
    `${reason} (current URL: ${page.url()}; ${diagnostics}). `
      + 'Use interactive `npm run login` if a bot check or consent overlay is blocking Sign in.',
  );
}

export async function navigateToHomeExchangeAuthLogin(page: HeadlessLoginPage): Promise<void> {
  await dismissCookieConsentModal(page);

  if (isAuthHomeExchangeLoginUrl(new URL(page.url()))) {
    return;
  }

  await waitForSignInControl(page);
  const clickedSignIn = await clickVisibleSignInControl(page);
  if (!clickedSignIn) {
    await throwHeadlessAuthNavigationError(
      page,
      'Headless login could not find a Sign in control on www.homeexchange.com',
    );
  }

  try {
    await page.waitForURL(isAuthHomeExchangeLoginUrl, { timeout: SIGN_IN_NAVIGATION_TIMEOUT_MS });
  } catch {
    await throwHeadlessAuthNavigationError(
      page,
      'Headless login could not reach HomeExchange auth after clicking Sign in',
    );
  }
}

function visiblePasswordFields(page: HeadlessLoginPage): HeadlessLoginLocator {
  return page.locator(LOGIN_PASSWORD_FIELD_SELECTOR).filter({ visible: true });
}

async function waitForLoginEmailField(page: HeadlessLoginPage) {
  const emailField = page.locator(LOGIN_EMAIL_FIELD_SELECTOR).first();
  try {
    await emailField.waitFor({ state: 'visible', timeout: LOGIN_FORM_TIMEOUT_MS });
  } catch {
    const diagnostics = await formatHeadlessLoginPageDiagnostics(page);
    throw new HeadlessLoginError(
      `Headless login could not find the email field (current URL: ${page.url()}; ${diagnostics}). `
        + 'A cookie consent modal, bot check, or Auth0 error page may be blocking the login form.',
    );
  }
  return emailField;
}

async function waitForLoginPasswordField(page: HeadlessLoginPage) {
  const passwordField = visiblePasswordFields(page).first();
  try {
    await passwordField.waitFor({ state: 'visible', timeout: LOGIN_FORM_TIMEOUT_MS });
  } catch {
    const diagnostics = await formatHeadlessLoginPageDiagnostics(page);
    throw new HeadlessLoginError(
      `Headless login could not find the password field (current URL: ${page.url()}; ${diagnostics}). `
        + 'Auth0 may still be on the email step, or a hidden decoy field replaced the real password input.',
    );
  }
  return passwordField;
}

export async function submitHeadlessHomeExchangeLogin(
  page: HeadlessLoginPage,
  credentials: { email: string; password: string },
): Promise<void> {
  await navigateToHomeExchangeAuthLogin(page);

  const emailField = await waitForLoginEmailField(page);
  await emailField.fill(credentials.email);

  const continueButton = page.locator(LOGIN_SUBMIT_BUTTON_SELECTOR).first();
  if (await visiblePasswordFields(page).count() === 0) {
    await continueButton.click();
  }

  const passwordField = await waitForLoginPasswordField(page);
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