import { chromium, type Browser } from 'playwright';
import { loadOptionalDotEnv } from '../../env';
import { resolveSessionPath } from '../../session';

loadOptionalDotEnv();
export const defaultSessionPath = resolveSessionPath();
export const interactiveViewport = { width: 1440, height: 900 } as const;

export function interactiveContextInit(): { viewport: typeof interactiveViewport } {
  return { viewport: interactiveViewport };
}

export async function launchInteractiveBrowser(
  launch: () => Promise<Browser> = () => chromium.launch({ headless: false }),
): Promise<Browser> {
  return launch();
}