# Consuming org reusable workflows

Shared GitHub Actions behavior lives in [osloer-industries/.github](https://github.com/osloer-industries/.github).
This repository keeps **thin caller workflows** under `.github/workflows/` and pins each `uses:` ref to a full
commit SHA with a `# vX.Y.Z` comment (for example
`osloer-industries/.github/.github/workflows/ci-passed.yml@<full-sha> # vX.Y.Z`).
The org contract, input defaults, and copy-paste YAML live in
[consuming-workflows.md](https://github.com/osloer-industries/.github/blob/main/docs/consuming-workflows.md)
on that repository. See [org reusable releases](https://github.com/osloer-industries/.github/releases) for tagged
commits to pin.

Grant **job-level** `actions: read` on the workflow-security calling job (not at workflow level; Sonar rule
`githubactions:S8264`).

## Callers in this repository

| Caller file | Org reusable | Notes |
| --- | --- | --- |
| [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) (`ci-paths-scope` job) | `ci-paths-scope.yml` | Docs-only skip and `workflows-changed`, `product-code-changed`, `run-codeql` outputs; gates heavy jobs. |
| same (`workflow-security` job) | `workflow-security.yml` | actionlint + zizmor when `workflows-changed` is true; **job**-level `actions: read`. |
| same (`agent-files-guard` job) | `agent-files-guard.yml` | Enforces `AGENTS.md`-only agent instruction policy. |
| same (`agents-md-lint` job) | `agents-md-lint.yml` | Verifies the org workflow block in `AGENTS.md` matches `agents-org-workflow-block.md` at the pinned reusables release. |
| same (`adr-lint` job) | `adr-lint.yml` | ADR frontmatter and sections under `docs/adr/` (no-op notice when no numbered ADRs exist). |
| same (`pr-why-section` job) | `pr-why-section.yml` | Pull requests only: non-empty `## Why` in the PR description (Dependabot / Release Please exempt). |
| same (`quality` job) | `node-npm-quality.yml` | `check`; `fetch-depth: 0`; `pr-pre-check-script: scripts/check-guardrail-changes.ts`; nested `packages/eslint-sonarjs`. |
| same (`codeql` job) | `codeql-javascript-typescript.yml` | On PRs when `run-codeql` is true; always on `push` / `schedule` / `merge_group` when full CI runs. Public repo: default Code Scanning upload. Weekly schedule on `CI`. |
| same (`sonar-analyze` job) | `sonarqube-cloud-node.yml` | Skipped on `merge_group`; on PRs when `product-code-changed` is false **and** `workflows-changed` is true; `coverage-npm-script: coverage:sonar`. |
| same (`sonar-zero-open-issues` job) | `sonarcloud-zero-issues.yml` | Pull requests when `product-code-changed` is true or `workflows-changed` is false; `ce-task-id` from `sonar-analyze`. |
| same (`ci-passed` job) | `ci-passed.yml` | Aggregate required check **`ci-passed / ci-passed`**. |
| same (`consuming-org-reusables-doc` job) | *(in-repo)* | `node scripts/check-consuming-org-reusables-doc.ts`. |
| [`.github/workflows/dependency-review.yml`](../.github/workflows/dependency-review.yml) | `dependency-review.yml` | Job-level `security-events: write`. |
| [`.github/workflows/pr-title.yml`](../.github/workflows/pr-title.yml) | `semantic-pull-request.yml` | `pull_request` types `opened` / `reopened` / `edited` only. |
| [`.github/workflows/release.yml`](../.github/workflows/release.yml) | `release-please.yml` | Release GitHub App; `reviewer-environment: osloer-reviewer`; `RELEASE_APP_PRIVATE_KEY` + `vars.OSLOER_RELEASE_APP_ID`. |
| [`.github/workflows/auto-merge.yml`](../.github/workflows/auto-merge.yml) | `auto-merge.yml` | Pin matches `ci.yml`; `cron: "15 6,12,18 * * *"` / `workflow_dispatch`; `reviewer-environment: osloer-reviewer`; Dependabot patch/minor + Release Please patch/minor only (`allow-human-prs: false`). |

Dependabot `github-actions` updates on `/` bump Action SHAs and org reusable workflow SHAs together (`ci(deps)` group
`osloer-reusables`).

## SonarCloud

This project uses the **CI scanner** (`sonarqube-cloud-node.yml`), not SonarCloud Automatic Analysis alone. PRs also
run `sonarcloud-zero-issues.yml` inside `ci-passed`.

Configure [`sonar-project.properties`](../sonar-project.properties) and repository or organization secret `SONAR_TOKEN`.

## Private repository CodeQL

This repository is **public** and uses default Code Scanning upload. Private org repos without GitHub Advanced Security
should set `code-scanning-upload: false` and keep `fail-on-sarif-level: error` per the org doc.

## Release and auto-merge credentials

Configure GitHub Environment **`osloer-reviewer`** (deployment branches **`main`** only) with secret
**`RELEASE_APP_PRIVATE_KEY`** (PEM for the osloer-reviewer GitHub App), plus repository variable
**`OSLOER_RELEASE_APP_ID`**. Do not store the PEM in repository or organization secrets outside that environment.
