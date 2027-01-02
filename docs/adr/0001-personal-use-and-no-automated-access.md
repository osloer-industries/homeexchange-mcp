---
adr: "0001"
title: Personal use only, with no automated access to HomeExchange
status: accepted
created: 2026-11-15
updated: 2026-12-27
changelog:
  - date: 2026-11-15
    summary: Decided after reviewing the HomeExchange Terms.
  - date: 2026-12-27
    summary: Recorded as an ADR.
---

# ADR 0001: Personal use only, with no automated access to HomeExchange

## Status

Accepted

## Context

This server calls HomeExchange's private, undocumented API with the user's own login. The project is unofficial.
[Issue 109](https://github.com/osloer-industries/homeexchange-mcp/issues/109)
reviewed the HomeExchange Terms, which ban bots, data mining, multiple accounts and sharing credentials.

## Decision

- The server runs locally, for the maintainer's personal, non-commercial use.
- Nothing accesses HomeExchange automatically: no CI job, no schedule, no test account, and no session stored in GitHub.
- The package is not published to npm or to an MCP registry.
- Checks against the live service are started by hand, on the maintainer's machine, with his own session.

## Consequences

- API changes are noticed only when something breaks or when the maintainer runs a check.
- CI relies on synthetic fixtures.
- The request for a hosted endpoint conflicts with this decision and is still open as
  [issue 10](https://github.com/osloer-industries/homeexchange-mcp/issues/10).

## Alternatives considered

- **A scheduled check with a test account:** rejected. The Terms ban automated access and extra accounts.
- **A hosted server:** rejected. It would hold other people's sessions and go beyond personal use.
- **An official integration:** preferred if HomeExchange ever offers one, as the README says.
