import * as fs from 'node:fs';
import { chromium } from 'playwright';
import { type Browser, type LoginPage, type SessionCookie } from '../../application/ports/browser';
import { resolveSessionPath } from '../../session';
import { defaultSessionPath, interactiveContextInit } from './interactive-session';
import { adaptPlaywrightLoginPage } from './playwright-login-page';
import { captureSessionFromPage } from './session-capture';

function playwrightBrowserAdapter(browser: {
  close(): Promise<void>;
  isConnected(): boolean;
  on(event: 'disconnected', listener: () => void): void;
}): Browser<LoginPage, SessionCookie> {
  return {
    close: () => browser.close(),
    isConnected: () => browser.isConnected(),
    newContext: () => Promise.reject(new Error('Attached browser does not create new contexts')),
    on: (event: 'disconnected', listener: () => void) => {
      if (event === 'disconnected') browser.on('disconnected', listener);
    },
  };
}

export async function loginOverCdp(cdpUrl: string, sessionPath = defaultSessionPath()): Promise<void> {
  const browser = await chromium.connectOverCDP(cdpUrl);
  const context = browser.contexts()[0] ?? await browser.newContext(interactiveContextInit());
  const page = context.pages()[0] ?? await context.newPage();
  await captureSessionFromPage(playwrightBrowserAdapter(browser), context, adaptPlaywrightLoginPage(page), {
    sessionPath,
    skipCloseOnSave: true,
  });
}

export async function loginFromStorageState(
  storageStatePath: string,
  sessionPath = resolveSessionPath(),
): Promise<void> {
  if (!fs.existsSync(storageStatePath)) {
    throw new Error(`Storage state file not found: ${storageStatePath}`);
  }
  const launched = await chromium.launch({ headless: true });
  try {
    const context = await launched.newContext({
      ...interactiveContextInit(),
      storageState: storageStatePath,
    });
    const page = await context.newPage();
    await captureSessionFromPage(playwrightBrowserAdapter(launched), context, adaptPlaywrightLoginPage(page), {
      sessionPath,
      requireAuthenticatedSave: true,
      storageImport: true,
    });
  } finally {
    if (launched.isConnected()) {
      await launched.close();
    }
  }
}