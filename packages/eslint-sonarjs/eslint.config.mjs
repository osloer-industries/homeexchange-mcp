// Tooling rationale: ADR 0009 (../../docs/adr/0009-tooling-and-quality-gate-stack.md)
import path from "node:path";
import { fileURLToPath } from "node:url";

import tsParser from "@typescript-eslint/parser";
import sonarjs from "eslint-plugin-sonarjs";

import { buildSonarjsFlatRules } from "./sonarjs-rules.mjs";

const repoRoot = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const recommended = sonarjs.configs.recommended;
const sonarRules = buildSonarjsFlatRules();

const tsFiles = ["src/**/*.ts", "scripts/**/*.ts", "scripts/**/*.mts"];
const jsFiles = ["scripts/**/*.mjs", "packages/**/*.mjs"];

export default [
  {
    ignores: ["dist/**", "coverage/**", "node_modules/**"],
  },
  {
    name: "sonarjs/shift-left-ts",
    files: tsFiles,
    plugins: recommended.plugins,
    rules: sonarRules,
    settings: recommended.settings ?? {},
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        project: ["./tsconfig.eslint.json"],
        tsconfigRootDir: repoRoot,
      },
    },
  },
  {
    name: "sonarjs/shift-left-js",
    files: jsFiles,
    plugins: recommended.plugins,
    rules: sonarRules,
    settings: recommended.settings ?? {},
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
    },
  },
];
