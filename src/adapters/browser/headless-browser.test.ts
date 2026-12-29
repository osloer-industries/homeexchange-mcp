import { describe, expect, it } from 'vitest';
import {
  headlessChromiumLaunchOptions,
  headlessContextInit,
  HEADLESS_USER_AGENT,
} from './headless-browser';

describe('headless browser defaults', () => {
  it('uses a non-default user agent and automation-controlled blink feature disabled', () => {
    expect(headlessChromiumLaunchOptions()).toMatchObject({
      headless: true,
      args: ['--disable-blink-features=AutomationControlled'],
    });
    expect(headlessContextInit()).toMatchObject({
      userAgent: HEADLESS_USER_AGENT,
      locale: 'en-US',
      viewport: { width: 1440, height: 900 },
    });
  });
});