import { loginOverCdp, loginFromStorageState } from './adapters/browser/alternate-login';
import { loginFromEnvCredentials } from './adapters/browser/headless-env-login';
import { createLoginBrowserLauncher, parseLoginArgv, shouldSkipBrowserClose } from './adapters/browser/login-options';
import { login } from './adapters/browser/login';

export async function loginFromArgv(argv: string[] = process.argv.slice(2)): Promise<void> {
  const parsed = parseLoginArgv(argv);
  if (parsed.headless) {
    await loginFromEnvCredentials();
    return;
  }
  if (parsed.storageStatePath) {
    await loginFromStorageState(parsed.storageStatePath);
    return;
  }
  if (parsed.cdpUrl) {
    await loginOverCdp(parsed.cdpUrl);
    return;
  }
  await login({
    launchBrowser: createLoginBrowserLauncher(parsed),
    skipCloseOnSave: shouldSkipBrowserClose(parsed),
  });
}