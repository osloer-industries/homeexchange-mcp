export function defaultCliErrorHandler(error: unknown): void {
  console.error(error);
  process.exitCode = 1;
}

export function runAsMain(
  entryModule: typeof module,
  run: () => Promise<void>,
  onError: (error: unknown) => void = defaultCliErrorHandler,
): void {
  if (require.main === entryModule) {
    void run().catch(onError);
  }
}