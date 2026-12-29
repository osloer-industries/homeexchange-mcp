import { describe, expect, it, vi } from 'vitest';

describe('interactive-session', () => {
  it('loads optional dotenv before resolving the default session path', async () => {
    const calls: string[] = [];
    vi.resetModules();
    vi.doMock('../../env', () => ({
      loadOptionalDotEnv: () => {
        calls.push('env');
      },
    }));
    vi.doMock('../../session', () => ({
      resolveSessionPath: () => {
        calls.push('session');
        return '/mock/session.json';
      },
    }));

    const mod = await import('./interactive-session');
    expect(mod.defaultSessionPath()).toBe('/mock/session.json');
    expect(calls).toEqual(['env', 'session']);
    vi.doUnmock('../../env');
    vi.doUnmock('../../session');
    vi.resetModules();
  });
});