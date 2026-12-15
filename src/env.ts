import * as fs from 'node:fs';
import * as path from 'node:path';
import { packageRootFromSessionModule } from './session';

let loaded = false;

/** Load optional `.env` from the package root (Node 24 `process.loadEnvFile`). Idempotent. */
export function loadOptionalDotEnv(): void {
  if (loaded) return;
  loaded = true;
  const envPath = path.join(packageRootFromSessionModule(), '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    process.loadEnvFile(envPath);
  } catch {
    // Ignore unreadable or invalid env files; explicit exports still work.
  }
}