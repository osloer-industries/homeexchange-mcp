# Agent Policy

## HomeExchange MCP safety

This repository can access private HomeExchange account data. Treat all session
files, cookies, bearer tokens, member data, messages, and exchange details as
sensitive. Never print, commit, upload, or copy them into issues or pull
requests.

### Approval-required tools

An agent must obtain explicit, per-call user approval immediately before it
invokes any tool that changes remote HomeExchange state:

- `send_message`
- `start_conversation`
- `pre_approve_exchange`
- `archive_conversation`
- `add_favorite`
- `remove_favorite`

Do not treat an earlier general request, a test plan, or tool availability as
approval. Before calling one of these tools, state the exact action and target,
and wait for the user to confirm it.

### Read-only validation

Read-only tools may be used for validation, but return only the minimum
necessary summary. Redact names, addresses, message contents, booking dates,
and identifiers unless the user specifically needs them.

### Toolchain

Use the Node.js 24 version in `.nvmrc` / `.node-version` (`engines.node` is
`>=24 <25`). Install with `npm ci` and run `npm run check` before opening a
pull request. `npm run typecheck` is authoritative; Oxlint adds type-aware
promise, complexity, and focused-test checks but does not replace TypeScript.

Keep branch, function, line, and statement coverage at or above 80%. Send session
credentials only to trusted HomeExchange API and BFF origins; validate every URL
before making a request. Do not broaden the trusted-origin allowlist without
explicit review.

### Local MCP validation

Use `npm run test:mcp` to verify the built server through its real local stdio
MCP connection. This is credential-free and must not make network requests.
Use `npm run test:mcp -- --live` only when a current local `session.json` is
available and a read-only account check is intended. It must never print API
responses or session data. See the local-testing section in `README.md`.

Browser automation (Playwright) follows
[docs/playwright-ci-dependencies.md](docs/playwright-ci-dependencies.md): CI
uses `npm ci --ignore-scripts`; install browsers locally or in an explicit step.

## Enforced escape-hatch rules (Oxlint)

These rules are CI-enforced in production code, tests, and tooling. Fix root
causes instead of bypassing checks.

| Rule | Prefer instead |
| --- | --- |
| `typescript/no-explicit-any` | `unknown` plus narrowing, generics, or Zod schemas |
| `typescript/ban-ts-comment` (all `@ts-*`, including described `@ts-expect-error`) | Fix the type error; in tests pass bad input as `unknown` through the real parser |
| `typescript/no-non-null-assertion` | Guards, optional chaining, or an explicit throw on invalid state |
| `typescript/consistent-type-assertions` (`never`; `as const` / `satisfies` allowed) | Zod `parse` / `safeParse`, type guards, typed test fixtures |
| `osloer/no-definite-assignment` (`scripts/oxlint-plugin-osloer.mts`) | Initialise `x!:` fields and variables, or use `T \| undefined` and narrow |
| `unicorn/no-abusive-eslint-disable` | No blanket disables; shrink the suppression baseline instead |
| `no-empty` (`allowEmptyCatch: false`) | Handle or rethrow errors explicitly |
| `reportUnusedDisableDirectives` | Remove stale disable comments |

SonarJS (`npm run lint:sonarjs`) also enforces `sonarjs/no-trivial-assertions`
and shift-left rules such as `no-await-in-loop` and `@typescript-eslint/require-await`.
The suppression baseline (`scripts/suppression-baseline.json`) may only shrink;
run `npm run lint:suppressions` after cleanup.

Gate canaries in `scripts/gate-self.test.mts` assert Oxlint and SonarJS reject each
escape hatch. Org spec: [typescript-node-template#121](https://github.com/osloer-industries/typescript-node-template/issues/121).

<!-- org-agent-workflow:start v0.1.8 -->

## Agent workflow (org-wide, keep identical across osloer-industries repos)

These rules apply to every agent (Claude, Codex, Cursor, Grok, any other) working in this repo.

### Quality

- Never cut corners on quality or architecture. Fix root causes. No `continue-on-error`, `|| true`, skipped or
  deleted tests, lowered thresholds, ignore or suppress comments, `NOSONAR`, exclusions, new lint/Sonar rule
  exceptions or overrides, audit ignores, `--legacy-peer-deps`, or `--force`.
- SonarCloud issues are resolved only by fixing code, never by marking them false positive or won't-fix.
- TypeScript first: write all code, scripts, and tooling in TypeScript (use the repo's runtime and
  package manager (`engines` / `packageManager`)). Use another language only when absolutely
  necessary for performance or because a required library exists only there, and justify the
  exception in the PR. Never Python for repo scripts.
- `AGENTS.md` is the only agent instruction file; never add `CLAUDE.md` or tool-specific rule files.
- **Exact dependency versions:** Use exact pins in `dependencies`, `devDependencies`,
  `optionalDependencies`, and `overrides` (no `^`, `~`, `>=`, `*`, `x`, or other ranges).
  `engines`, `devEngines`, and `peerDependencies` may use ranges (compatibility constraints, not
  installs). npm repos set `save-exact=true` in `.npmrc`; bun repos set `[install] exact = true` in
  `bunfig.toml`. CI installs with a frozen lockfile only (`npm ci` / `bun install --frozen-lockfile`).
  When converting a repo, take versions from the current lockfile so behaviour does not change.
  Dependabot cooldown and grouping stay as they are.

### CI and workflows

- Pin GitHub Actions by full commit SHA with an accurate version comment. Org reusables from
  `osloer-industries/.github` are pinned `@<full sha> # v0.x.y` (a release tag, never `# main`).
- Every CI job feeds the single `ci-passed` aggregate job, including Workflow security, CodeQL and the SonarCloud
  zero-issues job. `ci-passed` is the only required status check.
- Only Dependabot patch/minor bumps and patch/minor release PRs auto-merge. Majors (or pre-1.0 breaking changes)
  never auto-merge; they wait for a human.
- Run the repo's linters, tests and pre-commit checks locally before pushing. The pre-commit hook is never skipped
  (`--no-verify` is not allowed).
- Never poll CI from the shell. If your environment delivers CI notifications for the PR head, wait for them and fix
  failures; otherwise push and stop.

### Issues, labels, assignment and status

- Status is one label per open issue: `status:ready` (free), `status:blocked` (add a "blocked by" link) or
  `status:needs-decision` (owner). On `owner-task` issues agents only draft and comment.
- Claim only a ready issue with no assignee, open PR or `claim:` comment under 48 hours old: assign your account and
  comment `claim: <agent and session>`, since agents share accounts. One claimant per issue.
- A claim idle for 48 hours with no open PR has lapsed; say you are taking over, then claim.
- In the PR, write `Closes #<issue>` and remove `status:ready`. If you stop early, comment what is left and unassign.
- After closing an issue, mark those it unblocked `status:ready`. Epics may add rules, not replace these.
- No issue: say so in the PR. No status labels: claim anyway and tell the owner; do not create labels without approval.

### Pull requests

- Open every PR with a plain-language `## Why` at the top (original request, linked issue such as `Closes #…`,
  and the problem solved). Use the [org pull request template](https://github.com/osloer-industries/.github/blob/main/.github/pull_request_template.md);
  see the repository `AGENTS.md` for repo-specific verification steps.
- Open pull requests as **drafts** by default. Mark them ready for review only when the PR is ready to merge: up to date
  with the default branch (0 commits behind), no merge conflicts, **`ci-passed`** green on the current head (pending is
  not ready), and all review threads resolved (no open SonarCloud issues or outstanding requested changes). If the PR
  falls behind the default branch or receives new review comments after being marked ready, convert it back to draft
  until those conditions hold again. CodeQL skips draft PRs; caller `pull_request` triggers need
  `ready_for_review` so undrafting re-runs CI.
- Keep PRs focused and reviewable, link the issues they close, and prefer simplification (less code, fewer
  dependencies, removed duplication).
- Resolve conflicts by merging the base branch in. Never rebase a pushed branch, never force-push, never bypass
  branch protection.
- Fix anything that blocks merge readiness yourself. Ask a human only when a real decision or ambiguity needs one.
- Never touch secrets, permissions, repo settings or rulesets without explicit human approval.

### Architecture Decision Records (ADRs)

- Numbered ADRs live under docs/adr/ (four-digit prefix filenames) and follow the template at
  docs/adr/TEMPLATE.md in osloer-industries/.github.
- Every numbered ADR uses YAML frontmatter with: `adr` (4-digit quoted string matching the filename prefix),
  `title` (matching the H1 after the `ADR NNNN:` prefix), `status` (`proposed`, `accepted`, `deprecated`, or
  `superseded`, matching the first non-empty line under `## Status`), `created` and `updated` (`YYYY-MM-DD`,
  with `updated` on or after `created`), and a non-empty `changelog` list of `{ date: YYYY-MM-DD, summary }` entries
  with real calendar dates.
- Whenever you edit an existing numbered ADR, bump `updated` and append a `changelog` entry.
- Keep a docs/adr/.markdownlint.json that disables `MD025` (YAML `title` plus H1 false positive) while respecting repo
  `MD013` line-length limits elsewhere.

<!-- org-agent-workflow:end -->

## Repository CI layout

Quality gates run on GitHub Actions. Shared security and CodeQL steps call pinned
[org reusable workflows](docs/consuming-org-reusables.md) at
`osloer-industries/.github` (SHA pinned with `# v0.x.y` in each caller; bump via
Dependabot `ci(deps)` / `osloer-reusables`).

| Workflow | Purpose |
| --- | --- |
| `CI` | Org reusables: ci-paths-scope, workflow-security, agent-files-guard, agents-md-lint, adr-lint, PR Why section (pull requests), Quality (`check`), org-reusable doc sync, CodeQL, Sonar **Analyze** + PR-only zero-open-issues, and aggregate **`ci-passed`** |
| `Dependency review` | Org reusable; high-severity dependency changes on pull requests |
| `Pull request title` | Org reusable semantic PR title |
| `Release` | Org reusable Release Please (osloer-reviewer app + environment) |
| `Auto-merge` | Scheduled Dependabot / Release Please patch-minor auto-merge via osloer-reviewer |

Do not add workflow-level `actions: read` on `CI` (Sonar rule `githubactions:S8264`);
the `workflow-security` job grants `actions: read` at job scope only.
