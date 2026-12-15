import { clearInterval, clearTimeout, setInterval, setTimeout } from 'node:timers';
import { type Browser, type LoginPage, type SessionCookie } from '../../application/ports/browser';

type CookieContext = {
  cookies(): Promise<SessionCookie[]>;
};
import { isHomeExchangeHostname } from '../../security';
import { getUserId } from './user-id';
import { claimExclusiveSave, closeBrowserWhenConnected, writeSessionJson } from './session-json';

export type SessionCaptureOptions = {
  log?: (message: string) => void;
  sessionPath: string;
  skipCloseOnSave?: boolean;
  storageImport?: boolean;
  waitForSave?: (save: () => Promise<void>) => Promise<void>;
};

export async function captureSessionFromPage(
  browser: Browser<LoginPage, SessionCookie>,
  context: CookieContext,
  page: LoginPage,
  {
    log = console.log,
    sessionPath,
    skipCloseOnSave = false,
    storageImport = false,
    waitForSave,
  }: SessionCaptureOptions,
): Promise<void> {
  let token: string | null = null;
  let userId: string | null = null;
  let cookies: SessionCookie[] = [];
  const saving = { active: false };
  let autoSaveTimer: ReturnType<typeof setTimeout> | undefined;

  const refreshCookies = async (): Promise<void> => {
    try {
      cookies = (await context.cookies())
        .filter((cookie) => isHomeExchangeHostname(cookie.domain))
        .map(({ name, value, domain }) => ({ name, value, domain }));
    } catch {
      // The browser may already be closed. Keep the most recently captured cookies.
    }
  };

  const save = async (): Promise<void> => {
    if (!claimExclusiveSave(saving)) return;
    if (autoSaveTimer) clearTimeout(autoSaveTimer);
    await refreshCookies();
    writeSessionJson(sessionPath, { token, cookies, userId });
    log(`Session saved locally with ${cookies.length} trusted HomeExchange cookies.`);
    await closeBrowserWhenConnected(browser, { skipClose: skipCloseOnSave });
    process.stdin.pause();
  };

  const scheduleAutoSave = async (): Promise<void> => {
    if (saving.active || autoSaveTimer || !userId) return;
    await refreshCookies();
    if (cookies.length === 0) return;
    log('Signed-in session detected. Saving the local session...');
    autoSaveTimer = setTimeout(() => { void save(); }, 1_000);
  };

  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!isHomeExchangeHostname(url.hostname)) return;

    const authorization = request.headers().authorization;
    if (authorization && authorization !== 'Bearer undefined' && !token) {
      token = authorization;
      void scheduleAutoSave();
    }

    userId ??= getUserId(url);
    void scheduleAutoSave();
  });
  browser.on('disconnected', () => { void save(); });

  if (storageImport) {
    log('Importing HomeExchange session from storage state and capturing API token...');
  } else {
    log('HomeExchange login opened. Log in, then press Enter in this terminal (or close the browser window).');
  }
  await page.goto('https://www.homeexchange.com');
  await refreshCookies();
  const cookieRefresh = setInterval(() => { void refreshCookies(); }, 1_000);

  try {
    if (waitForSave) {
      await waitForSave(save);
    } else if (storageImport) {
      await waitForStorageImport(save, refreshCookies, () => ({ token, userId, cookieCount: cookies.length }));
    } else {
      await waitForInteractiveSave(save);
    }
  } finally {
    clearInterval(cookieRefresh);
  }
}

async function waitForInteractiveSave(save: () => Promise<void>): Promise<void> {
  process.stdin.resume();
  await new Promise<void>((resolve) => {
    const finish = (): void => { void save().finally(resolve); };
    process.stdin.once('data', finish);
    process.once('SIGINT', finish);
    process.once('SIGTERM', finish);
  });
}

async function waitForStorageImport(
  save: () => Promise<void>,
  refreshCookies: () => Promise<void>,
  readState: () => { token: string | null; userId: string | null; cookieCount: number },
): Promise<void> {
  const finishAt = Date.now() + 60_000;
  await new Promise<void>((resolve, reject) => {
    const timer = setInterval(() => {
      void (async () => {
        await refreshCookies();
        const state = readState();
        if (state.token && state.userId && state.cookieCount > 0) {
          clearInterval(timer);
          await save();
          resolve();
          return;
        }
        if (Date.now() >= finishAt) {
          clearInterval(timer);
          reject(
            new Error(
              'Storage state import timed out without an authenticated HomeExchange session. '
              + 'The existing session file was not modified.',
            ),
          );
        }
      })();
    }, 500);
  });
}