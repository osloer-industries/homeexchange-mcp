import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultCliErrorHandler } from './run-as-main';

describe('defaultCliErrorHandler', () => {
  afterEach(() => {
    process.exitCode = undefined;
  });

  it('sets a non-zero exit code when the CLI run fails', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    defaultCliErrorHandler(new Error('headless login failed'));

    expect(process.exitCode).toBe(1);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});