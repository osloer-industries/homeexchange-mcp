import { chromium, type Browser } from 'playwright';
import { resolveSessionPath } from '../../session';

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