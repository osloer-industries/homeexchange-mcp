import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { z } from 'zod';
import { InvalidSessionError } from './errors';

const CONFIG_DIR_NAME = 'homeexchange-mcp';
const SESSION_FILE_NAME = 'session.json';
const RECORD_SESSION_FILE_NAME = 'session.record.json';

export const sessionCookieSchema = z.object({
  domain: z.string(),
  name: z.string(),
  value: z.string(),
});

export const sessionSchema = z.object({
  cookies: z.array(sessionCookieSchema),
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

/**
 * Resolves where the login session is read and written.
 * Precedence: `HOMEEXCHANGE_SESSION_PATH`, legacy repo `session.json`, then XDG/APP DATA default.
 */
export function resolveSessionPath(): string {
  const fromEnv = process.env['HOMEEXCHANGE_SESSION_PATH'];
  if (fromEnv && fromEnv.length > 0) {
    return path.resolve(fromEnv);
  }
  const legacy = legacyRepoSessionPath();
  if (fs.existsSync(legacy)) {
    return legacy;
  }
  return defaultXdgSessionPath();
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