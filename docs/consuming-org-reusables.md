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
| [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) (`workflow-security` job) | `workflow-security.yml` | actionlint + zizmor; **job**-level `actions: read`. |
| same (`quality` job) | `node-npm-quality.yml` | `precommit`; `fetch-depth: 0`; `pr-pre-check-script: scripts/check-guardrail-changes.ts`; nested `packages/eslint-sonarjs`. |
| same (`codeql` job) | `codeql-javascript-typescript.yml` | Public repo: default Code Scanning upload. Weekly schedule on `CI`. |
| same (`sonar-analyze` job) | `sonarqube-cloud-node.yml` | Skipped on `merge_group`; `coverage-npm-script: coverage:sonar`. |
| same (`sonar-zero-open-issues` job) | `sonarcloud-zero-issues.yml` | Pull requests only; `ce-task-id` from `sonar-analyze`. |
| same (`ci-passed` job) | `ci-passed.yml` | Aggregate required check **`ci-passed / ci-passed`**. |
| same (`consuming-org-reusables-doc` job) | *(in-repo)* | `node scripts/check-consuming-org-reusables-doc.ts`. |
| [`.github/workflows/dependency-review.yml`](../.github/workflows/dependency-review.yml) | `dependency-review.yml` | Job-level `security-events: write`. |
| [`.github/workflows/pr-title.yml`](../.github/workflows/pr-title.yml) | `semantic-pull-request.yml` | `pull_request` types include `synchronize`. |
| [`.github/workflows/release.yml`](../.github/workflows/release.yml) | `release-please.yml` | `secrets.RELEASE_TOKEN`. |

Dependabot `github-actions` updates on `/` bump Action SHAs and org reusable workflow SHAs together (`ci(deps)` group
`osloer-reusables`).

## SonarCloud

This project uses the **CI scanner** (`sonarqube-cloud-node.yml`), not SonarCloud Automatic Analysis alone. PRs also
run `sonarcloud-zero-issues.yml` inside `ci-passed`.

Configure [`sonar-project.properties`](../sonar-project.properties) and repository or organization secret `SONAR_TOKEN`.

## Private repository CodeQL

This repository is **public** and uses default Code Scanning upload. Private org repos without GitHub Advanced Security
should set `code-scanning-upload: false` and keep `fail-on-sarif-level: error` per the org doc.
