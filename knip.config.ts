import type { KnipConfig } from "knip";

const config: KnipConfig = {
  workspaces: {
    ".": {
      entry: [
        // CLI entrypoints; npm scripts run their compiled dist/*.js output.
        "src/{analyze,login,mcp,record}.ts",
        "scripts/**/*.{mjs,mts}",
      ],
      project: ["src/**/*.ts", "scripts/**/*.{ts,mjs}"],
    },
    "packages/eslint-sonarjs": {
      entry: ["eslint.config.mjs", "**/*.test.mjs"],
      project: ["**/*.{mjs,ts}"],
    },
  },
};

export default config;