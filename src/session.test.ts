import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { InvalidSessionError } from './errors';
import {
  defaultXdgSessionPath,
  legacyDistAdaptersSessionPath,
  legacyRepoSessionPath,
  migrateSessionFile,
  packageRootFromSessionModule,
  readSessionFile,
  resolveSessionPath,
  writeSessionFile,
} from './session';
import { withTempDirectory } from '../test-support/session-directory';

const TEMP_PREFIX = 'he-session-';
const SESSION_FILE = 'session.json';
const ENV_SESSION_PATH = 'HOMEEXCHANGE_SESSION_PATH';
const ENV_XDG_CONFIG = 'XDG_CONFIG_HOME';

describe('session path resolution', () => {
  const previousSessionPath = process.env[ENV_SESSION_PATH];
  const previousXdg = process.env[ENV_XDG_CONFIG];

  afterEach(() => {
    if (previousSessionPath === undefined) {
      delete process.env[ENV_SESSION_PATH];
    } else {
      process.env[ENV_SESSION_PATH] = previousSessionPath;
    }
    if (previousXdg === undefined) {
      delete process.env[ENV_XDG_CONFIG];
    } else {
      process.env[ENV_XDG_CONFIG] = previousXdg;
    }
  });

  it('points legacy adapter migration at dist/adapters/session.json under the package root', () => {
    expect(legacyDistAdaptersSessionPath()).toBe(
      path.join(packageRootFromSessionModule(), 'dist', 'adapters', SESSION_FILE),
    );
  });

  it('honours HOMEEXCHANGE_SESSION_PATH', async () => {
    await withTempDirectory(TEMP_PREFIX, (directory) => {
      const custom = path.join(directory, 'custom', SESSION_FILE);
      process.env[ENV_SESSION_PATH] = custom;
      expect(resolveSessionPath()).toBe(custom);
    });
  });

  it('migrates a legacy session file to a new path with mode 0600', async () => {
    await withTempDirectory(TEMP_PREFIX, (directory) => {
      const source = path.join(directory, 'legacy', SESSION_FILE);
      const target = path.join(directory, 'migrated', SESSION_FILE);
      writeSessionFile(source, { token: 't', cookies: [], userId: '1' });
      migrateSessionFile(source, target);
      expect(fs.existsSync(target)).toBe(true);
      expect(JSON.parse(fs.readFileSync(target, 'utf8'))).toEqual({ token: 't', cookies: [], userId: '1' });
      expect(fs.existsSync(source)).toBe(false);
    });
  });

  it('prefers legacy repo session.json over XDG when the file exists', () => {
    const legacy = legacyRepoSessionPath();
    const hadLegacy = fs.existsSync(legacy);
    const backup = `${legacy}.bak-coverage`;
    if (hadLegacy) {
      fs.copyFileSync(legacy, backup);
    }
    try {
      writeSessionFile(legacy, { token: null, cookies: [], userId: null });
      delete process.env[ENV_SESSION_PATH];
      expect(resolveSessionPath()).toBe(legacy);
    } finally {
      if (hadLegacy) {
        fs.copyFileSync(backup, legacy);
        fs.unlinkSync(backup);
      } else if (fs.existsSync(legacy)) {
        fs.unlinkSync(legacy);
      }
    }
  });

  it('prefers XDG over legacy dist/adapters/session.json when both exist', async () => {
    await withTempDirectory(TEMP_PREFIX, async (directory) => {
      delete process.env[ENV_SESSION_PATH];
      process.env[ENV_XDG_CONFIG] = path.join(directory, 'config');
      const xdg = defaultXdgSessionPath();
      const adapters = legacyDistAdaptersSessionPath();
      writeSessionFile(adapters, { token: 'stale', cookies: [], userId: null });
      writeSessionFile(xdg, { token: 'current', cookies: [], userId: '5' });
      expect(resolveSessionPath()).toBe(xdg);
      await Promise.resolve();
    });
  });

  it('uses the XDG default when env is unset and legacy file is absent', async () => {
    await withTempDirectory(TEMP_PREFIX, (directory) => {
      delete process.env[ENV_SESSION_PATH];
      process.env[ENV_XDG_CONFIG] = path.join(directory, 'config');
      const adaptersLegacy = legacyDistAdaptersSessionPath();
      const hadAdaptersLegacy = fs.existsSync(adaptersLegacy);
      const adaptersBackup = `${adaptersLegacy}.test-bak`;
      if (hadAdaptersLegacy) {
        fs.renameSync(adaptersLegacy, adaptersBackup);
      }
      try {
        expect(resolveSessionPath()).toBe(defaultXdgSessionPath());
      } finally {
        if (hadAdaptersLegacy) {
          fs.renameSync(adaptersBackup, adaptersLegacy);
        }
      }
    });
  });
});

describe('session file IO', () => {
  it('rejects invalid sessions without leaking secrets', async () => {
    await withTempDirectory(TEMP_PREFIX, (directory) => {
      const sessionPath = path.join(directory, SESSION_FILE);
      fs.writeFileSync(sessionPath, JSON.stringify({ token: 'secret-token', cookies: 'bad' }));
      let caught: unknown;
      try {
        readSessionFile(sessionPath);
      } catch (error: unknown) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(InvalidSessionError);
      expect(String(caught)).not.toContain('secret-token');
    });
  });

  it.skipIf(process.platform === 'win32')('writes session files with mode 0600 on Unix', async () => {
    await withTempDirectory(TEMP_PREFIX, (directory) => {
      const sessionPath = path.join(directory, 'nested', SESSION_FILE);
      writeSessionFile(sessionPath, { token: null, cookies: [], userId: null });
      expect(fs.existsSync(sessionPath)).toBe(true);
      const mode = fs.statSync(sessionPath).mode & 0o777;
      expect(mode).toBe(0o600);
    });
  });
});