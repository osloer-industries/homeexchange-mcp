import { describe, expect, it } from 'vitest';
import { createLoginBrowserLauncher, parseLoginArgv, shouldSkipBrowserClose } from './login-options';

const SAMPLE_CDP = 'http://127.0.0.1:9222';
const SAMPLE_STATE = 'state.json';

describe('parseLoginArgv', () => {
  it('parses CDP, storage-state, and --headless flags', () => {
    expect(parseLoginArgv(['--cdp-url', SAMPLE_CDP])).toEqual({ cdpUrl: SAMPLE_CDP });
    expect(parseLoginArgv(['--storage-state', SAMPLE_STATE])).toEqual({ storageStatePath: SAMPLE_STATE });
    expect(parseLoginArgv(['--headless'])).toEqual({ headless: true });
  });
});

describe('createLoginBrowserLauncher', () => {
  it('returns a browser launcher function', () => {
    expect(typeof createLoginBrowserLauncher({})).toBe('function');
  });
});

describe('shouldSkipBrowserClose', () => {
  it('skips close only for CDP attach mode', () => {
    expect(shouldSkipBrowserClose({ cdpUrl: SAMPLE_CDP })).toBe(true);
    expect(shouldSkipBrowserClose({ storageStatePath: SAMPLE_STATE })).toBe(false);
    expect(shouldSkipBrowserClose({})).toBe(false);
  });
});