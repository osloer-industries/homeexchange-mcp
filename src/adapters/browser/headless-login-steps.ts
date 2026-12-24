export interface HeadlessLoginPage {
  getByRole(
    role: string,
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
  waitForLoadState(state?: string): Promise<void>;
  getByText(text: RegExp): {
    first(): { isVisible(): Promise<boolean> };
  };
}

export class HeadlessLoginError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HeadlessLoginError';
  }
}

export function isAuthHomeExchangeLoginUrl(url: URL): boolean {
  return url.hostname.toLowerCase() === 'auth.homeexchange.com';
}

export async function submitHeadlessHomeExchangeLogin(
  page: HeadlessLoginPage,
  credentials: { email: string; password: string },
): Promise<void> {
  const loginLink = page.getByRole('link', { name: /log\s*in|sign\s*in/i }).first();
  if (await loginLink.isVisible().catch(() => false)) {
    await loginLink.click();
  }

  try {
    await page.waitForURL(isAuthHomeExchangeLoginUrl, { timeout: 45_000 });
  } catch {
    // The login form may already be embedded on the current origin.
  }

  const emailField = page.locator('input[name="username"], input[name="email"], input[type="email"]').first();
  await emailField.waitFor({ state: 'visible', timeout: 45_000 });
  await emailField.fill(credentials.email);

  const continueButton = page.locator('button[type="submit"][name="action"], button[type="submit"]').first();
  if (await page.locator('input[name="password"], input[type="password"]').count() === 0) {
    await continueButton.click();
  }

  const passwordField = page.locator('input[name="password"], input[type="password"]').first();
  await passwordField.waitFor({ state: 'visible', timeout: 45_000 });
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