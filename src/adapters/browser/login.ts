import { type Browser, type LoginPage, type SessionCookie } from '../../application/ports/browser';
import { defaultSessionPath, interactiveContextInit, launchInteractiveBrowser } from './interactive-session';
import { captureSessionFromPage } from './session-capture';

export interface LoginOptions {
  launchBrowser?: () => Promise<Browser<LoginPage, SessionCookie>>;
  log?: (message: string) => void;
  sessionPath?: string;
  skipCloseOnSave?: boolean;
  waitForSave?: (save: () => Promise<void>) => Promise<void>;
}

export { getUserId } from './user-id';

export async function login({
  launchBrowser = launchInteractiveBrowser,
  log = console.log,
  sessionPath = defaultSessionPath(),
  skipCloseOnSave = false,
  waitForSave,
}: LoginOptions = {}): Promise<void> {
  const browser = await launchBrowser();
  const context = await browser.newContext(interactiveContextInit());
  const page = await context.newPage();
  const captureOptions: Parameters<typeof captureSessionFromPage>[3] = {
    log,
    sessionPath,
    skipCloseOnSave,
  };
  if (waitForSave) {
    captureOptions.waitForSave = waitForSave;
  }
  await captureSessionFromPage(browser, context, page, captureOptions);
}