/** Matches org reusable workflow `uses:` lines with SHA + `# vX.Y.Z` comment. */
export const ORG_REUSABLE_USES_PATTERN =
  /osloer-industries\/\.github\/\.github\/workflows\/([^\s@]+)@([0-9a-f]{40})\s*#\s*(v[^\s]+)/gu;

export interface OrgReusablePin {
  readonly workflowFile: string;
  readonly reusableName: string;
  readonly sha: string;
  readonly tag: string;
  readonly sourceYaml: string;
}

export interface OrgReusablePinOccurrence extends OrgReusablePin {
  readonly callerPath: string;
}

export function parseOrgReusablePinsFromYaml(
  yaml: string,
  callerPath: string,
): OrgReusablePinOccurrence[] {
  const pins: OrgReusablePinOccurrence[] = [];
  for (const match of yaml.matchAll(ORG_REUSABLE_USES_PATTERN)) {
    const reusableName = match[1] ?? "";
    const sha = match[2] ?? "";
    const tag = match[3] ?? "";
    if (reusableName.length === 0 || sha.length === 0 || tag.length === 0) {
      continue;
    }
    pins.push({
      callerPath,
      workflowFile: reusableName,
      reusableName,
      sha,
      tag,
      sourceYaml: callerPath,
    });
  }
  return pins;
}

export function collectPinsFromYamlFiles(
  files: ReadonlyArray<{ relativePath: string; content: string }>,
): OrgReusablePinOccurrence[] {
  const all: OrgReusablePinOccurrence[] = [];
  for (const file of files) {
    all.push(...parseOrgReusablePinsFromYaml(file.content, file.relativePath));
  }
  return all;
}

export function assertUniformOrgReusablePin(pins: ReadonlyArray<OrgReusablePinOccurrence>): {
  sha: string;
  tag: string;
} {
  if (pins.length === 0) {
    throw new Error("Expected at least one osloer-industries/.github reusable pin in workflow files.");
  }
  const first = pins[0];
  if (first === undefined) {
    throw new Error("Expected at least one osloer-industries/.github reusable pin in workflow files.");
  }
  for (const pin of pins) {
    if (pin.sha !== first.sha) {
      throw new Error(
        `Org reusable SHA mismatch: ${pin.callerPath} uses ${pin.sha}, expected ${first.sha} (from ${first.callerPath}).`,
      );
    }
    if (pin.tag !== first.tag) {
      throw new Error(
        `Org reusable tag mismatch: ${pin.callerPath} uses ${pin.tag}, expected ${first.tag} (from ${first.callerPath}).`,
      );
    }
    if (!/^[0-9a-f]{40}$/u.test(pin.sha)) {
      throw new Error(`Invalid org reusable SHA on ${pin.callerPath}: ${pin.sha}`);
    }
    if (!/^v\d+\.\d+\.\d+$/u.test(pin.tag)) {
      throw new Error(`Invalid org reusable tag comment on ${pin.callerPath}: ${pin.tag}`);
    }
  }
  return { sha: first.sha, tag: first.tag };
}

export interface RepoPinSummary {
  readonly label: string;
  readonly pins: ReadonlyArray<OrgReusablePinOccurrence>;
  readonly displayPin: string;
}

export function summarizeRepositoryPins(
  label: string,
  pins: ReadonlyArray<OrgReusablePinOccurrence>,
): RepoPinSummary {
  if (pins.length === 0) {
    return { label, pins, displayPin: "*none*" };
  }

  const tagToShas = new Map<string, Set<string>>();
  for (const pin of pins) {
    const shaSet = tagToShas.get(pin.tag) ?? new Set<string>();
    shaSet.add(pin.sha);
    tagToShas.set(pin.tag, shaSet);
  }

  const uniqueTags = [...tagToShas.keys()].toSorted((left, right) => left.localeCompare(right));
  const uniqueShas = [...new Set(pins.map((p) => p.sha))];

  if (uniqueTags.length === 1 && uniqueShas.length === 1) {
    const tag = uniqueTags[0] ?? "";
    const sha = uniqueShas[0] ?? "";
    return { label, pins, displayPin: `\`${sha}\` (\`# ${tag}\`)` };
  }

  const byFile = new Map<string, OrgReusablePinOccurrence[]>();
  for (const pin of pins) {
    const list = byFile.get(pin.callerPath) ?? [];
    list.push(pin);
    byFile.set(pin.callerPath, list);
  }
  const fileSummaries = [...byFile.entries()].map(([path, filePins]) => {
    const tags = [...new Set(filePins.map((p) => p.tag))];
    const shas = [...new Set(filePins.map((p) => p.sha))];
    if (tags.length === 1 && shas.length === 1) {
      return `\`${path}\` \`# ${tags[0] ?? ""}\``;
    }
    return `\`${path}\` mixed tags`;
  });
  return { label, pins, displayPin: fileSummaries.join("; ") };
}

export const TEMPLATE_CALLER_WORKFLOWS = [
  ".github/workflows/ci.yml",
  ".github/workflows/dependency-review.yml",
  ".github/workflows/pr-title.yml",
  ".github/workflows/release.yml",
  ".github/workflows/auto-merge.yml",
] as const;