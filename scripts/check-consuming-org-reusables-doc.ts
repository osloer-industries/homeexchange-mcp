import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const CONSUMING_ORG_REUSABLES_DOC = "docs/consuming-org-reusables.md";

/** Concrete `vMAJOR.MINOR.PATCH` tags (not the `vX.Y.Z` placeholder). */
const CONCRETE_VERSION_TAG = /# v\d+\.\d+\.\d+/gu;

/** Versioned blob links into the org `.github` repository (anchored so the host cannot be spoofed). */
const VERSIONED_ORG_GITHUB_BLOB =
  /(?:^|[^\w./-])github\.com\/osloer-industries\/\.github\/blob\/v\d+\.\d+\.\d+\//giu;

/** 40-char SHAs on lines that discuss org reusables (not `REUSABLES_SHA` or `<full-sha>` placeholders). */
const CONCRETE_ORG_REUSABLE_SHA_LINE =
  /osloer-industries\/\.github[\s\S]{0,200}@[0-9a-f]{40}/giu;

export interface DocDriftFinding {
  readonly line: number;
  readonly message: string;
}

export function isAllowedOrgReusableDocLine(line: string): boolean {
  if (line.includes("vX.Y.Z")) {
    return true;
  }
  if (line.includes("<full-sha>")) {
    return true;
  }
  if (line.includes("REUSABLES_SHA")) {
    return true;
  }
  return false;
}

export function findConsumingOrgReusablesDocDrift(content: string): DocDriftFinding[] {
  const lines = content.split("\n");
  const findings: DocDriftFinding[] = [];

  lines.forEach((line, index) => {
    const lineNumber = index + 1;
    if (isAllowedOrgReusableDocLine(line)) {
      return;
    }

    if (CONCRETE_VERSION_TAG.test(line)) {
      CONCRETE_VERSION_TAG.lastIndex = 0;
      findings.push({
        line: lineNumber,
        message:
          "Concrete org reusable version tag in consuming-org-reusables.md; use workflow pins in .github/workflows/ as source of truth.",
      });
    }

    if (VERSIONED_ORG_GITHUB_BLOB.test(line)) {
      VERSIONED_ORG_GITHUB_BLOB.lastIndex = 0;
      findings.push({
        line: lineNumber,
        message:
          "Versioned blob link to osloer-industries/.github; link to main docs or the releases page instead.",
      });
    }

    if (CONCRETE_ORG_REUSABLE_SHA_LINE.test(line)) {
      CONCRETE_ORG_REUSABLE_SHA_LINE.lastIndex = 0;
      findings.push({
        line: lineNumber,
        message: "Concrete org reusable SHA in consuming-org-reusables.md; point readers to .github/workflows/ci.yml.",
      });
    }
  });

  return findings;
}

export function runConsumingOrgReusablesDocCheckCli(moduleUrl: string): number {
  const repoRoot = resolve(dirname(fileURLToPath(moduleUrl)), "..");
  const docPath = resolve(repoRoot, CONSUMING_ORG_REUSABLES_DOC);
  const content = readFileSync(docPath, "utf8");
  const findings = findConsumingOrgReusablesDocDrift(content);

  if (findings.length === 0) {
    process.stdout.write(`${CONSUMING_ORG_REUSABLES_DOC} has no duplicated org reusable pins.\n`);
    return 0;
  }

  for (const finding of findings) {
    process.stderr.write(`${CONSUMING_ORG_REUSABLES_DOC}:${finding.line}: ${finding.message}\n`);
  }
  return 1;
}

function isDirectExecution(moduleUrl: string, argvEntry: string | undefined): boolean {
  if (argvEntry === undefined) return false;
  return moduleUrl === pathToFileURL(resolve(argvEntry)).href;
}

if (isDirectExecution(import.meta.url, process.argv[1])) {
  process.exit(runConsumingOrgReusablesDocCheckCli(import.meta.url));
}