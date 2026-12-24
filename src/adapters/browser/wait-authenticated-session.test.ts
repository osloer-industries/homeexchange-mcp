import { afterEach, describe, expect, it, vi } from 'vitest';
import { waitForAuthenticatedSession } from './wait-authenticated-session';

function readEmptyAuthState(): { token: null; userId: null; cookieCount: number } {
  return { token: null, userId: null, cookieCount: 0 };
}

describe('waitForAuthenticatedSession', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('saves once the session has token, user id, and cookies', async () => {
    vi.useFakeTimers();
    const save = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const refreshCookies = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    let reads = 0;
    const readState = () => {
      reads += 1;
      if (reads < 3) {
        return { token: null, userId: null, cookieCount: 0 };
      }
      return { token: 'Bearer ok', userId: '42', cookieCount: 2 };
    };

    const done = waitForAuthenticatedSession(save, refreshCookies, readState);
    await vi.advanceTimersByTimeAsync(1500);
    await done;

    expect(save).toHaveBeenCalledOnce();
    expect(refreshCookies.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('rejects when authentication is not observed before the timeout', async () => {
    vi.useFakeTimers();
    const save = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const refreshCookies = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const done = waitForAuthenticatedSession(save, refreshCookies, readEmptyAuthState, {
      timeoutMessage: 'still waiting',
    });
    await vi.advanceTimersByTimeAsync(61_000);
    await expect(done).rejects.toThrow('still waiting');
    expect(save).not.toHaveBeenCalled();
  });
});