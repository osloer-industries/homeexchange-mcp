import type { Browser, LoginPage, SessionCookie } from '../../application/ports/browser';
import { launchInteractiveBrowser } from './interactive-session';

export type LoginLaunchOptions = {
  cdpUrl?: string;
  headless?: boolean;
  storageStatePath?: string;
};

export function parseLoginArgv(argv: string[]): LoginLaunchOptions {
  const options: LoginLaunchOptions = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = argv[index + 1];
    if (arg === '--headless') {
      options.headless = true;
      continue;
    }
    if (arg === '--cdp-url' && next) {
      options.cdpUrl = next;
      index += 1;
      continue;
    }
    if (arg === '--storage-state' && next) {
      options.storageStatePath = next;
      index += 1;
    }
  }
  return options;
}

export function createLoginBrowserLauncher(
  options: LoginLaunchOptions,
): () => Promise<Browser<LoginPage, SessionCookie>> {
  if (options.storageStatePath) {
    return launchInteractiveBrowser;
  }
  return launchInteractiveBrowser;
}

export function shouldSkipBrowserClose(options: LoginLaunchOptions): boolean {
  return options.cdpUrl !== undefined;
}