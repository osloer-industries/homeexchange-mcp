import { clearInterval, clearTimeout, setInterval, setTimeout } from 'node:timers';
import { type Browser, type LoginPage, type SessionCookie } from '../../application/ports/browser';

type CookieContext = {
  cookies(): Promise<SessionCookie[]>;
};
import { isHomeExchangeHostname } from '../../security';
import { claimExclusiveSave, closeBrowserWhenConnected, writeSessionJson } from './session-json';
import { bindSessionCaptureListeners, type SessionCaptureMutableState } from './session-capture-listeners';
import { waitForAuthenticatedSession } from './wait-authenticated-session';

export type SessionCaptureOptions = {
  headlessLogin?: () => Promise<void>;
  log?: (message: string) => void;
  requireAuthenticatedSave?: boolean;
  sessionPath: string;
  skipCloseOnSave?: boolean;
  storageImport?: boolean;
  waitForSave?: (save: () => Promise<void>) => Promise<void>;
};

function isAuthenticatedCaptureState(state: {
  token: string | null;
  userId: string | null;
  cookieCount: number;
}): boolean {
  return Boolean(state.token && state.userId && state.cookieCount > 0);
}

function readSessionCaptureAuthState(state: SessionCaptureMutableState): {
  token: string | null;
  userId: string | null;
  cookieCount: number;
} {
  return {
    token: state.token,
    userId: state.userId,
    cookieCount: state.cookies.length,
  };
}

export async function captureSessionFromPage(
  browser: Browser<LoginPage, SessionCookie>,
  context: CookieContext,
  page: LoginPage,
  {
    log = console.log,
    requireAuthenticatedSave = false,
    sessionPath,
    skipCloseOnSave = false,
    storageImport = false,
    headlessLogin,
    waitForSave,
  }: SessionCaptureOptions,
): Promise<void> {
  const state: SessionCaptureMutableState = {
    token: null,
    oauth: undefined,
    userId: null,
    cookies: [],
  };
  const saving = { active: false };
  let autoSaveTimer: ReturnType<typeof setTimeout> | undefined;

  const refreshCookies = async (): Promise<void> => {
    try {
      state.cookies = (await context.cookies())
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
    if (requireAuthenticatedSave && !isAuthenticatedCaptureState(readAuthState())) {
      saving.active = false;
      return;
    }
    writeSessionJson(sessionPath, {
      token: state.token,
      cookies: state.cookies,
      oauth: state.oauth,
      userId: state.userId,
    });
    log(`Session saved locally with ${state.cookies.length} trusted HomeExchange cookies.`);
    await closeBrowserWhenConnected(browser, { skipClose: skipCloseOnSave });
    process.stdin.pause();
  };

  const scheduleAutoSave = (): void => {
    void (async () => {
      if (saving.active || autoSaveTimer || !state.userId) return;
      await refreshCookies();
      if (state.cookies.length === 0) return;
      log('Signed-in session detected. Saving the local session...');
      autoSaveTimer = setTimeout(() => { void save(); }, 1_000);
    })();
  };

  const readAuthState = () => readSessionCaptureAuthState(state);

  bindSessionCaptureListeners(page, state, scheduleAutoSave);
  browser.on('disconnected', () => { void save(); });

  logSessionCaptureMode(log, { headlessLogin: Boolean(headlessLogin), storageImport });
  await page.goto('https://www.homeexchange.com');
  await refreshCookies();
  const cookieRefresh = setInterval(() => { void refreshCookies(); }, 1_000);

  try {
    await completeSessionCapture({
      readAuthState,
      refreshCookies,
      save,
      storageImport,
      ...(headlessLogin ? { headlessLogin } : {}),
      ...(waitForSave ? { waitForSave } : {}),
    });
  } finally {
    clearInterval(cookieRefresh);
  }
}

async function completeSessionCapture({
  headlessLogin,
  readAuthState,
  refreshCookies,
  save,
  storageImport,
  waitForSave,
}: {
  headlessLogin?: () => Promise<void>;
  readAuthState: () => { token: string | null; userId: string | null; cookieCount: number };
  refreshCookies: () => Promise<void>;
  save: () => Promise<void>;
  storageImport: boolean;
  waitForSave?: (save: () => Promise<void>) => Promise<void>;
}): Promise<void> {
  if (waitForSave) {
    await waitForSave(save);
    return;
  }
  if (headlessLogin) {
    await headlessLogin();
    await waitForAuthenticatedSession(save, refreshCookies, readAuthState, {
      timeoutMessage:
        'Headless env login timed out without an authenticated HomeExchange session. '
        + 'Check credentials, captcha, or multi-factor requirements.',
    });
    return;
  }
  if (storageImport) {
    await waitForAuthenticatedSession(save, refreshCookies, readAuthState, {
      timeoutMessage:
        'Storage state import timed out without an authenticated HomeExchange session. '
        + 'The existing session file was not modified.',
    });
    return;
  }
  await waitForInteractiveSave(save);
}

function logSessionCaptureMode(
  log: (message: string) => void,
  options: { headlessLogin: boolean; storageImport: boolean },
): void {
  if (options.headlessLogin) {
    log('Starting headless HomeExchange login from environment credentials...');
    return;
  }
  if (options.storageImport) {
    log('Importing HomeExchange session from storage state and capturing API token...');
    return;
  }
  log('HomeExchange login opened. Log in, then press Enter in this terminal (or close the browser window).');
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