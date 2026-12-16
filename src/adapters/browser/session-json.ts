import { sessionSchema, writeSecureJsonFile, writeSessionFile } from '../../session';

export function writeSessionJson(sessionPath: string, payload: unknown): void {
  const parsed = sessionSchema.safeParse(payload);
  if (parsed.success) {
    writeSessionFile(sessionPath, parsed.data);
    return;
  }
  writeSecureJsonFile(sessionPath, payload);
}

export async function closeBrowserWhenConnected(browser: {
  close(): Promise<void>;
  isConnected(): boolean;
}, options?: { skipClose?: boolean }): Promise<void> {
  if (options?.skipClose) return;
  if (browser.isConnected()) await browser.close();
}

export function claimExclusiveSave(saving: { active: boolean }): boolean {
  if (saving.active) return false;
  saving.active = true;
  return true;
}