import type { KnipConfig } from "knip";

const config: KnipConfig = {
  "dependency-cruiser": true,
  workspaces: {
    ".": {
      entry: [
        "src/mcp.ts",
        "scripts/**/*.{mjs,mts}",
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