import type { BrowserContextOptions, LaunchOptions, Page } from 'playwright';
import { interactiveContextInit } from './interactive-session';

const HEADLESS_CHROMIUM_ARGS = ['--disable-blink-features=AutomationControlled'] as const;

export const HEADLESS_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function headlessChromiumLaunchOptions(): LaunchOptions {
  return {
    headless: true,
    args: [...HEADLESS_CHROMIUM_ARGS],
  };
}

export function headlessContextInit(): BrowserContextOptions {
  return {
    ...interactiveContextInit(),
    userAgent: HEADLESS_USER_AGENT,
    locale: 'en-US',
  };
}

export async function installHeadlessStealthInitScript(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', {
      get: () => false,
    });
  });
}