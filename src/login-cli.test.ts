import { beforeEach, describe, expect, it, vi } from 'vitest';

const { loginOverCdp, loginFromStorageState, loginFromEnvCredentials, login } = vi.hoisted(() => ({
  loginOverCdp: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  loginFromStorageState: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  loginFromEnvCredentials: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  login: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
}));

vi.mock('./adapters/browser/alternate-login', () => ({
  loginOverCdp,
  loginFromStorageState,
}));

vi.mock('./adapters/browser/headless-env-login', () => ({ loginFromEnvCredentials }));

vi.mock('./adapters/browser/login', () => ({ login }));

import { loginFromArgv } from './login-cli';

describe('loginFromArgv', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('routes --from-env headless logins', async () => {
    await loginFromArgv(['--from-env']);
    expect(loginFromEnvCredentials).toHaveBeenCalledOnce();
    expect(login).not.toHaveBeenCalled();
  });

  it('routes storage-state imports', async () => {
    await loginFromArgv(['--storage-state', 'state.json']);
    expect(loginFromStorageState).toHaveBeenCalledWith('state.json');
    expect(login).not.toHaveBeenCalled();
  });

  it('routes CDP attach logins', async () => {
    await loginFromArgv(['--cdp-url', 'http://127.0.0.1:9222']);
    expect(loginOverCdp).toHaveBeenCalledWith('http://127.0.0.1:9222');
  });

  it('falls back to interactive login', async () => {
    await loginFromArgv([]);
    expect(login).toHaveBeenCalledOnce();
  });
});