import { describe, expect, it } from "vitest";

import sonarjsConfig from "./eslint.config.mjs";
import {
  buildSonarjsFlatRules,
  recommendedSeverityToError,
  sonarCloudShiftLeftRules,
} from "./sonarjs-rules.mjs";

describe("recommendedSeverityToError", () => {
  it("drops off rules", () => {
    expect(recommendedSeverityToError("off")).toBeUndefined();
    expect(recommendedSeverityToError(0)).toBeUndefined();
  });

  it("promotes warn and error to error", () => {
    expect(recommendedSeverityToError("warn")).toEqual(["error"]);
    expect(recommendedSeverityToError("error")).toEqual(["error"]);
    expect(recommendedSeverityToError(1)).toEqual(["error"]);
    expect(recommendedSeverityToError(2)).toEqual(["error"]);
  });

  it("preserves options while forcing error", () => {
    expect(recommendedSeverityToError(["warn", { threshold: 15 }])).toEqual(["error", { threshold: 15 }]);
  });
});

describe("buildSonarjsFlatRules", () => {
  it("includes SonarCloud shift-left rules", () => {
    const rules = buildSonarjsFlatRules();
    for (const name of Object.keys(sonarCloudShiftLeftRules)) {
      expect(rules[name]).toBe("error");
    }
  });

  it("never emits warn severities", () => {
    const rules = buildSonarjsFlatRules();
    const levels = Object.values(rules).map((severity) =>
      Array.isArray(severity) ? severity[0] : severity,
    );
    expect(levels.every((level) => level === "error")).toBe(true);
  });
});

describe("eslint.config.mjs", () => {
  it("applies buildSonarjsFlatRules to TS and JS blocks", () => {
    const expectedRules = buildSonarjsFlatRules();
    const tsBlock = sonarjsConfig.find((block) => block.name === "sonarjs/shift-left-ts");
    const jsBlock = sonarjsConfig.find((block) => block.name === "sonarjs/shift-left-js");
    expect(tsBlock?.rules).toEqual(expectedRules);
    expect(jsBlock?.rules).toEqual(expectedRules);
    expect(tsBlock?.rules?.["no-await-in-loop"]).toBe("error");
  });
});