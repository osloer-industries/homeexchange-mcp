import { vi } from 'vitest';

export function createMockPlaywrightBrowser<TContext>(
  context: TContext,
  close: () => Promise<void>,
  onDisconnected?: (listener: () => void) => void,
): {
  close: () => Promise<void>;
  isConnected: () => boolean;
  newContext: ReturnType<typeof vi.fn<() => Promise<TContext>>>;
  on: (event: 'disconnected', listener: () => void) => void;
} {
  return {
    close,
    isConnected: () => true,
    newContext: vi.fn(() => Promise.resolve(context)),
    on: (_event: 'disconnected', listener: () => void) => {
      onDisconnected?.(listener);
    },
  };
}