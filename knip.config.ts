import type { KnipConfig } from "knip";

const config: KnipConfig = {
  "dependency-cruiser": true,
  workspaces: {
    ".": {
      entry: [
        // CLI entrypoints; npm scripts run their compiled dist/*.js output.
        "src/{analyze,api,login,mcp,record}.ts",
        "scripts/**/*.{mjs,mts,ts}",
      ],
      project: ["src/**/*.ts", "scripts/**/*.{ts,mjs,mts}", "test-support/**/*.ts"],
    },
    "packages/eslint-sonarjs": {
      entry: ["eslint.config.mjs", "**/*.test.mjs"],
      project: ["**/*.{mjs,ts}"],
    },
  },
};

export default config;