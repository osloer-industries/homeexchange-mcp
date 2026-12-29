import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { z } from 'zod';
import { InvalidSessionError } from './errors';

const CONFIG_DIR_NAME = 'homeexchange-mcp';
const SESSION_FILE_NAME = 'session.json';
const RECORD_SESSION_FILE_NAME = 'session.record.json';

const sessionCookieSchema = z.object({
  domain: z.string(),
  name: z.string(),
  value: z.string(),
});

const sessionOAuthSchema = z.object({
  accessTokenExpiresAt: z.number().int().positive().optional(),
  clientId: z.string().min(1),
  refreshToken: z.string().min(1),
});

export const sessionSchema = z.object({
  cookies: z.array(sessionCookieSchema),
  oauth: sessionOAuthSchema.optional(),
  token: z.string().nullable(),
  userId: z.string().nullable(),
});

export type Session = z.infer<typeof sessionSchema>;

/** Directory containing the compiled `session.js` module (`dist/` in development builds). */
export function packageRootFromSessionModule(): string {
  return path.resolve(__dirname, '..');
}

export function legacyRepoSessionPath(): string {
  return path.join(packageRootFromSessionModule(), SESSION_FILE_NAME);
}

/** Session path used by pre-#160 builds (`dist/adapters/session.json`). */
export function legacyDistAdaptersSessionPath(): string {
  return path.join(packageRootFromSessionModule(), 'dist', 'adapters', SESSION_FILE_NAME);
}

export function defaultXdgSessionPath(): string {
  if (process.platform === 'win32') {
    const appData = process.env['APPDATA'] ?? path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, CONFIG_DIR_NAME, SESSION_FILE_NAME);
  }
  const configHome = process.env['XDG_CONFIG_HOME'] ?? path.join(os.homedir(), '.config');
  return path.join(configHome, CONFIG_DIR_NAME, SESSION_FILE_NAME);
}

export function defaultRecordSessionPath(): string {
  return path.join(packageRootFromSessionModule(), RECORD_SESSION_FILE_NAME);
}

let legacyAdapterMigrationAttempted = false;

function migrateLegacyDistAdaptersSessionIfNeeded(): boolean {
  if (legacyAdapterMigrationAttempted) return false;
  legacyAdapterMigrationAttempted = true;
  if (process.env['HOMEEXCHANGE_SESSION_PATH']) return false;

  const source = legacyDistAdaptersSessionPath();
  if (!fs.existsSync(source)) return false;

  const target = defaultXdgSessionPath();
  if (fs.existsSync(target)) return false;

  migrateSessionFile(source, target);
  return true;
}

export function migrateSessionFile(source: string, target: string): void {
  if (fs.existsSync(target)) return;
  const session = readSessionFile(source);
  writeSessionFile(target, session);
  try {
    fs.unlinkSync(source);
  } catch {
    // Keep the legacy file if removal fails; reads still prefer the migrated target.
  }
}

/**
 * Resolves where the login session is read and written.
 * Precedence: `HOMEEXCHANGE_SESSION_PATH`, legacy repo `session.json`,
 * migrated XDG path (from `dist/adapters/session.json`), then XDG default.
 */
export function resolveSessionPath(): string {
  const fromEnv = process.env['HOMEEXCHANGE_SESSION_PATH'];
  if (fromEnv && fromEnv.length > 0) {
    return path.resolve(fromEnv);
  }
  migrateLegacyDistAdaptersSessionIfNeeded();
  const legacy = legacyRepoSessionPath();
  if (fs.existsSync(legacy)) {
    return legacy;
  }
  const xdg = defaultXdgSessionPath();
  if (fs.existsSync(xdg)) {
    return xdg;
  }
  const adaptersLegacy = legacyDistAdaptersSessionPath();
  if (fs.existsSync(adaptersLegacy)) {
    return adaptersLegacy;
  }
  return xdg;
}

export function readSessionFile(sessionPath: string): Session {
  if (!fs.existsSync(sessionPath)) {
    throw new Error(`No session found at ${sessionPath}. Run: npm run login`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(sessionPath, 'utf8'));
  } catch {
    throw new InvalidSessionError(sessionPath, 'file is not valid JSON');
  }
  const result = sessionSchema.safeParse(parsed);
  if (!result.success) {
    throw new InvalidSessionError(sessionPath, 'schema validation failed');
  }
  return result.data;
}

function ensurePrivateDirectory(sessionPath: string): void {
  const directory = path.dirname(sessionPath);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  try {
    fs.chmodSync(directory, 0o700);
  } catch {
    // Best-effort on platforms that restrict chmod (e.g. some Windows FS).
  }
}

export function writeSecureJsonFile(sessionPath: string, payload: unknown): void {
  ensurePrivateDirectory(sessionPath);
  fs.writeFileSync(sessionPath, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
  try {
    fs.chmodSync(sessionPath, 0o600);
  } catch {
    // Best-effort on platforms that restrict chmod (e.g. some Windows FS).
  }
}

const sessionUpdateListeners = new Set<() => void>();

export function subscribeSessionFileUpdates(listener: () => void): () => void {
  sessionUpdateListeners.add(listener);
  return () => {
    sessionUpdateListeners.delete(listener);
  };
}

function notifySessionFileUpdated(): void {
  for (const listener of sessionUpdateListeners) {
    listener();
  }
}

export function writeSessionFile(sessionPath: string, session: Session): void {
  writeSecureJsonFile(sessionPath, session);
  notifySessionFileUpdated();
}