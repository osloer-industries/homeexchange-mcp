import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  assertUniformOrgReusablePin,
  collectPinsFromYamlFiles,
  parseOrgReusablePinsFromYaml,
  summarizeRepositoryPins,
} from "./org-reusable-pins.js";

const FIXTURE_DIR = new URL("./fixtures/fleet-adoption/", import.meta.url);
const TEMPLATE_CI_FIXTURE = "template-ci.yml";
const CI_WORKFLOW_PATH = ".github/workflows/ci.yml";
const RELEASE_WORKFLOW_PATH = ".github/workflows/release.yml";

describe("org-reusable-pins", () => {
  it("ignores malformed pin lines", () => {
    const yaml = [
      "jobs:",
      "  noop:",
      "    uses: osloer-industries/.github/.github/workflows/ci.yml@short # v0.0.0",
    ].join("\n");
    expect(parseOrgReusablePinsFromYaml(yaml, CI_WORKFLOW_PATH)).toEqual([]);
  });

  it("rejects mixed org reusable tags", () => {
    const templateCi = readFileSync(new URL(TEMPLATE_CI_FIXTURE, FIXTURE_DIR), "utf8");
    const mixedTags = templateCi.replaceAll("# v0.1.11", "# v0.1.12");
    const pins = collectPinsFromYamlFiles([
      { relativePath: CI_WORKFLOW_PATH, content: templateCi },
      { relativePath: ".github/workflows/other.yml", content: mixedTags },
    ]);
    expect(() => assertUniformOrgReusablePin(pins)).toThrow(/tag mismatch/u);
  });

  it("rejects mixed org reusable SHAs", () => {
    const templateCi = readFileSync(new URL(TEMPLATE_CI_FIXTURE, FIXTURE_DIR), "utf8");
    const mixedRelease = readFileSync(new URL("homeexchange-release.yml", FIXTURE_DIR), "utf8");
    const pins = collectPinsFromYamlFiles([
      { relativePath: CI_WORKFLOW_PATH, content: templateCi },
      { relativePath: RELEASE_WORKFLOW_PATH, content: mixedRelease },
    ]);
    expect(() => assertUniformOrgReusablePin(pins)).toThrow(/SHA mismatch/u);
  });

  it("summarizes uniform pins and mixed files", () => {
    const templateCi = readFileSync(new URL(TEMPLATE_CI_FIXTURE, FIXTURE_DIR), "utf8");
    const mixedRelease = readFileSync(new URL("homeexchange-release.yml", FIXTURE_DIR), "utf8");

    const uniform = summarizeRepositoryPins(
      "demo",
      collectPinsFromYamlFiles([{ relativePath: CI_WORKFLOW_PATH, content: templateCi }]),
    );
    expect(uniform.displayPin).toContain("aaaaaaaa");
    expect(uniform.displayPin).toContain("v0.1.11");

    const mixed = summarizeRepositoryPins(
      "demo",
      collectPinsFromYamlFiles([
        { relativePath: CI_WORKFLOW_PATH, content: templateCi },
        { relativePath: RELEASE_WORKFLOW_PATH, content: mixedRelease },
      ]),
    );
    expect(mixed.displayPin).toContain("release.yml");

    const empty = summarizeRepositoryPins("demo", []);
    expect(empty.displayPin).toBe("*none*");
  });

  it("rejects semver tags that do not match the org pin comment convention", () => {
    const badTag = [
      "jobs:",
      "  q:",
      "    uses: osloer-industries/.github/.github/workflows/ci-passed.yml@aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa # v0.1.11-extra",
    ].join("\n");
    const pins = parseOrgReusablePinsFromYaml(badTag, CI_WORKFLOW_PATH);
    expect(() => assertUniformOrgReusablePin(pins)).toThrow(/Invalid org reusable tag/u);
  });
});