import { vi } from 'vitest';
import type { HeadlessLoginLocator } from '../src/adapters/browser/headless-login-steps';

type CountSource = number | (() => number);

function resolveCount(value?: CountSource, fallback = 0): number {
  if (typeof value === 'function') {
    return value();
  }
  return value ?? fallback;
}

export function createHeadlessLoginLocatorStub(config?: {
  count?: CountSource;
  visibleCount?: CountSource;
  waitForFails?: boolean;
  fill?: ReturnType<typeof vi.fn<(value: string) => Promise<void>>>;
  click?: ReturnType<typeof vi.fn<() => Promise<void>>>;
}): HeadlessLoginLocator {
  const fill = config?.fill ?? vi.fn<(value: string) => Promise<void>>().mockResolvedValue(undefined);
  const click = config?.click ?? vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const field = {
    waitFor: () => (config?.waitForFails ? Promise.reject(new Error('timeout')) : Promise.resolve()),
    fill,
    click,
  };
  const baseCount = () => resolveCount(config?.count);
  const visibleCount = () => resolveCount(config?.visibleCount, baseCount());
  return {
    first: () => field,
    count: () => Promise.resolve(baseCount()),
    filter: ({ visible }) => createHeadlessLoginLocatorStub({
      ...config,
      count: visible ? visibleCount : baseCount,
    }),
  };
}