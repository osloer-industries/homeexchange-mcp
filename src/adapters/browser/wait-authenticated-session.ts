import { clearInterval, setInterval } from 'node:timers';

export async function waitForAuthenticatedSession(
  save: () => Promise<void>,
  refreshCookies: () => Promise<void>,
  readState: () => { token: string | null; userId: string | null; cookieCount: number },
  options?: { timeoutMessage?: string },
): Promise<void> {
  const finishAt = Date.now() + 60_000;
  const timeoutMessage = options?.timeoutMessage
    ?? 'Timed out without an authenticated HomeExchange session. The existing session file was not modified.';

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
          reject(new Error(timeoutMessage));
        }
      })();
    }, 500);
  });
}