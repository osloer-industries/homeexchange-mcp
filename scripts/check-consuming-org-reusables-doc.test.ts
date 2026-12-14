import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CONSUMING_ORG_REUSABLES_DOC,
  findConsumingOrgReusablesDocDrift,
} from "./check-consuming-org-reusables-doc.js";

describe("check-consuming-org-reusables-doc", () => {
  it("allows placeholder pins and rejects concrete org reusable versions", () => {
    const allowed = [
      "Pin with `@<full-sha> # vX.Y.Z` on every line.",
      "See [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) for the current pin.",
      "uses: osloer-industries/.github/.github/workflows/foo.yml@REUSABLES_SHA",
    ].join("\n");
    expect(findConsumingOrgReusablesDocDrift(allowed)).toEqual([]);

    const drift = [
      "from this template (org reusable pin **`# v0.1.10`**).",
      "See https://github.com/osloer-industries/.github/blob/v0.1.10/.github/workflows/auto-merge.yml",
      "uses: osloer-industries/.github/.github/workflows/ci.yml@b7de8bdeeaf4d7646d37b4d1b0ee51e4d72640eb # v0.1.10",
    ].join("\n");
    const findings = findConsumingOrgReusablesDocDrift(drift);
    expect(findings.length).toBeGreaterThanOrEqual(2);
  });

  it("passes on the checked-in consuming-org-reusables doc", () => {
    const content = readFileSync(new URL(`../${CONSUMING_ORG_REUSABLES_DOC}`, import.meta.url), "utf8");
    expect(findConsumingOrgReusablesDocDrift(content)).toEqual([]);
  });
});