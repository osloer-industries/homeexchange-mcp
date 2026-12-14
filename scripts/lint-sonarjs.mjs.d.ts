export declare function eslintSonarjsInstallMarker(): string;

export declare function ensureEslintSonarjsDependencies(
  runInstall?: (args: string[], options?: { cwd?: string; stdio?: "inherit" }) => void,
): string;

export declare function runLintSonarjs(
  userArgs: readonly string[],
  options?: {
    runInstall?: (args: string[], options?: { cwd?: string; stdio?: "inherit" }) => void;
    spawn?: typeof import("node:child_process").spawnSync;
    execPath?: string;
  },
): import("node:child_process").SpawnSyncReturns<string>;