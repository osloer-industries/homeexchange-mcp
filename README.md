<div align="center">

# 🏠 homeexchange-mcp

**An unofficial MCP server for [HomeExchange](https://www.homeexchange.com)**

Search homes · Read messages · Manage favourites · All from your AI client

[![Version](https://img.shields.io/github/v/release/osloer-industries/homeexchange-mcp?color=FF6B35&label=version)](https://github.com/osloer-industries/homeexchange-mcp/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-FF6B35)](LICENSE)
[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=osloer-industries_homeexchange-mcp&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=osloer-industries_homeexchange-mcp)
[![Unofficial](https://img.shields.io/badge/status-unofficial-grey)](https://github.com/osloer-industries/homeexchange-mcp#disclaimer)

> **Unofficial project.** Not affiliated with or endorsed by HomeExchange SAS.
> Personal use only — see [disclaimer](#disclaimer).

</div>

---

## What you can do

Once connected, ask your AI client things like:

- *"Find homes in Lisbon for 2 guests in July, GuestPoints only"*
- *"Show me my unanswered messages"*
- *"Send a message to conversation 12345 asking about parking"*
- *"What homes have I favourited?"*
- *"Show the availability calendar for home 1950607"*
- *"Any new homes matching my saved searches?"*

**33 tools across four categories** (parameters and annotations: [docs/TOOLS.md](docs/TOOLS.md)):

| Category | Tools |
|----------|-------|
| 🔍 **Search & discovery** | `search_homes` · `get_home` · `get_home_calendar` · `get_recommendations` · `list_my_homes` · `list_favorites` · `add_favorite` · `remove_favorite` · `list_saved_searches` · `check_saved_search_alerts` |
| 📋 **Account** | `list_my_exchanges` · `get_conversation_stats` · `search_conversations` · `get_home_calendars` · `list_wishlists` · `get_saved_search_homes` · `list_they_love_my_home_folders` · `list_they_love_my_home_counts` · `list_homes_that_favorited_mine` · `get_guestpoints_balance` · `get_dashboard_banner` |
| 💬 **Messaging** | `list_conversations` · `get_conversation` · `get_messages` · `get_exchange_request` · `send_message` · `start_conversation` · `pre_approve_exchange` · `archive_conversation` |
| 👤 **Users** | `get_user_profile` · `get_user_ratings` · `get_user_achievements` · `get_user_response_time` |

---

## How it works

```
  npm run login
       │
  Browser opens → you log in once
       │
  session file  (token + cookies, stays local — see configuration below)
       │
  npm run mcp
       │
  MCP Server (local, stdio)
       │
  ┌────┴──────────────────────────────┐
  │                 │                 │
  search &       messaging          users          account
  discovery      (8 tools)        (4 tools)      (11 tools)
  (10 tools)         │                │              │
       │             └────────┬───────┘
       └────────────────┘
                 │
     api.homeexchange.com
     bff.homeexchange.com
```

Auth is captured once via your real browser session — no credentials stored in code. The MCP server runs locally and makes direct API calls on your behalf. Works with any MCP-compatible client.

---

## Quick start

### 1. Install

```bash
npm install
npm run build
npx playwright install chromium
```

### 2. Capture your session

```bash
npm run login
```

A browser opens. Log in to HomeExchange, then press **Enter** in the terminal (or close the browser window). The session is saved to the resolved session path (by default `session.json` in the repo if it already exists, otherwise `~/.config/homeexchange-mcp/session.json`). Files are written mode `0600`.

**Attach to your own browser (password manager / CDP):**

```bash
# Start Chrome or Chromium with remote debugging, sign in to HomeExchange there, then:
npm run login -- --cdp-url http://127.0.0.1:9222
```

The attach flow leaves your browser running when it finishes.

**Import Playwright storage state:**

```bash
npm run login -- --storage-state /path/to/storage-state.json
```

> When a login captures an Auth0 refresh token (`oauth` block in `session.json`), the API client renews expired bearer tokens automatically via `auth.homeexchange.com` before failing. The MCP server reloads `session.json` when it changes (no connector restart). If refresh is unavailable or fails, re-run `npm run login`.

**Headless login from environment variables (unattended agents):**

```bash
export HOMEEXCHANGE_EMAIL='you@example.com'
export HOMEEXCHANGE_PASSWORD='your-password'
npm run login -- --headless
```

Credentials are read only from the environment for this command. They are never written to `session.json`, logged, or echoed in errors. Captcha, two-factor authentication, or invalid credentials stop headless login with a clear error — use interactive `npm run login` instead.

When `HOMEEXCHANGE_EMAIL` and `HOMEEXCHANGE_PASSWORD` are set, the MCP API client may perform one headless re-login after OAuth refresh fails (once per outage, not in a loop).

### Configuration

| Variable | Purpose |
|----------|---------|
| `HOMEEXCHANGE_SESSION_PATH` | Override session file location |
| `HOMEEXCHANGE_EMAIL` / `HOMEEXCHANGE_PASSWORD` | Optional headless login (`npm run login -- --headless`) and automatic re-login when refresh fails |
| (migration) | Upgrades copy `dist/adapters/session.json` to the XDG path automatically when present |
| (session path) | When both XDG and legacy `dist/adapters/session.json` exist, the XDG file is used so stale adapter copies cannot shadow updates |
| `HOMEEXCHANGE_TIMEOUT_MS` | Upstream HTTP timeout (default `15000`) |
| `HOMEEXCHANGE_MIN_INTERVAL_MS` | Minimum gap between upstream requests (default `0`) |
| `HOMEEXCHANGE_GEOCODING_TOKEN` | Personal geocoding token for `search_homes` with `location` |

When running `node dist/mcp.js` from this repo, a `.env` file in the package root is loaded automatically (see `.env.example`). MCP clients do not read `.env`; set variables in the client's `env` block (example below).

### 3. Start the MCP server

```bash
npm run mcp
```

## Local MCP testing

The project includes a local end-to-end smoke test. It builds the server,
starts it over stdio, performs the MCP handshake, and confirms that all tools
are available. It does not need a HomeExchange session and makes no network
requests.

```bash
npm run test:mcp
```

To run the built server in the same form used by the smoke test:

```bash
npm run mcp:local
```

After completing `npm run login`, you can also validate one read-only
HomeExchange call without displaying any account data:

```bash
npm run test:mcp -- --live
```

The live check calls `list_my_homes`. Do not use it for testing changes that
write data, and never commit `session.json`, `.env`, or `saved-search-alerts.json`.

---

## Client setup

Works with any MCP client that supports stdio transport.

### Claude Desktop

`~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "homeexchange": {
      "command": "node",
      "args": ["/absolute/path/to/homeexchange-mcp/dist/mcp.js"],
      "env": {
        "HOMEEXCHANGE_GEOCODING_TOKEN": "your-personal-token-if-needed"
      }
    }
  }
}
```

Run `npm run build` after `npm install`. Use `node dist/mcp.js` (not `npm run mcp`) in client configs so stdout stays MCP-clean.

### Claude Code

```bash
claude mcp add homeexchange -- node /absolute/path/to/homeexchange-mcp/dist/mcp.js
```

### Cursor

`~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "homeexchange": {
      "command": "node",
      "args": ["/absolute/path/to/homeexchange-mcp/dist/mcp.js"],
      "env": {
        "HOMEEXCHANGE_GEOCODING_TOKEN": "your-personal-token-if-needed"
      }
    }
  }
}
```

### Zed

`.zed/settings.json`:

```json
{
  "context_servers": {
    "homeexchange": {
      "command": { "path": "node", "args": ["/absolute/path/to/homeexchange-mcp/dist/mcp.js"] }
    }
  }
}
```

---

## Tool reference

### 🔍 Search & discovery

#### `search_homes`
Search listings by location, dates, guests, exchange type, and the same extended filters as the site search UI. Returns **compact** listings (beds, responsiveness, ratings, GuestPoints — no host names/photos). Set `verbose=true` for the raw BFF JSON. The legacy response header is off by default; set `legacy_response=true` if you need the older shape.

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `location` | string | No | — | City, region, or country (requires `HOMEEXCHANGE_GEOCODING_TOKEN`) |
| `checkin` | string | No | — | `YYYY-MM-DD` (both dates required to filter) |
| `checkout` | string | No | — | `YYYY-MM-DD` |
| `guests` | number | No | `2` adults | Shorthand for adult count when `adults` is omitted |
| `adults` | number | No | `2` | Adult guests |
| `children` | number | No | `0` | Child guests |
| `exchange_type` | string | No | — | `GuestPoints` · `simultaneous` · `non_simultaneous` · `reciprocal` |
| `home_type` | string | No | — | `house` · `apartment` · `other` |
| `limit` | number | No | `20` | Page size (1–200) |
| `offset` | number | No | `0` | Pagination offset |
| `verbose` | boolean | No | `false` | Raw BFF payload |
| `legacy_response` | boolean | No | `false` | Send `X-LEGACY-RESPONSE: true` |
| `bedrooms` | number | No | — | Minimum bedrooms |
| `bathrooms` | number | No | — | Minimum bathrooms |
| `beds` | object | No | — | Bed counts: `{ adults?, children?, babies? }` (not guest headcount) |
| `exclude_temporary_beds` | boolean | No | — | `filters: no-bed-up` |
| `guestpoints_min` / `guestpoints_max` | number | No | — | GuestPoints per night range |
| `verified_only` | boolean | No | — | `filters: home-verified` |
| `responsive_hosts_only` | boolean | No | — | `filters: response-rate-above-threshold` |
| `amenities` | string[] | No | — | Amenity slugs |
| `surroundings` | string[] | No | — | Surrounding tags (`surrounding` in BFF) |
| `points_of_interest` | string[] | No | — | POI slugs |
| `private_room` | boolean | No | — | Private room vs entire place |
| `primary_residence` | boolean | No | — | Primary residence only |
| `favorites_only` | boolean | No | — | Your favourites only |
| `they_love_my_home` | boolean | No | — | `filters: favouring-my-homes` |
| `reverse_search` | boolean | No | — | Reverse search |
| `preferred_destination` | string | No | — | With reverse search |
| `collection` | boolean | No | — | Luxury collection (`luxury`) |
| `groups` | string[] | No | — | Group filter |
| `exclude_animals` | boolean | No | — | Exclude homes with animals |
| `pets_to_care_for` | boolean | No | — | Pets to care for |
| `professional_cleaning` | boolean | No | — | Professional cleaner |
| `eco_level` | number | No | — | Eco level |
| `sort` | string | No | — | `relevance` · `newest` · `most_recent_availabilities` |

#### `get_home`
Full details for a listing.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `home_id` | string | **Yes** | Numeric home ID |

#### `get_home_calendar`
Availability calendar — blocked and open dates for a home.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `home_id` | string | **Yes** | Numeric home ID |

#### `get_recommendations`
Personalised picks based on your profile and history.

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `limit` | number | No | `8` | Number of results |

#### `list_my_homes`
Your own listings (compact summary by default).

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `verbose` | boolean | No | `false` | Return the raw `/v1/homes/me` payload when `true` |

#### `list_favorites`
Your saved homes (compact summaries with wishlist/folder references).

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `limit` | number | No | `20` | Number of results |
| `page` | number | No | `1` | Page number |
| `wishlist_id` | string | No | — | Filter to a favorite folder when supported |
| `verbose` | boolean | No | `false` | Return the raw BFF payload when `true` |

#### `add_favorite`
Save a home to your favourites.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `home_id` | string | **Yes** | Home ID |

#### `remove_favorite`
Remove a home from your favourites.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `home_id` | string | **Yes** | Home ID |

#### `list_saved_searches`
Your saved search filters.

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `limit` | number | No | `100` | Number of results |

#### `check_saved_search_alerts`
Re-run saved searches and compare matching home ids with the local snapshot `saved-search-alerts.json` (gitignored). The first run stores the current ids as a baseline. Later runs report ids that were not in the previous snapshot, then replace the snapshot with the current ids.

Each selected search is posted to `/search/homes` with the same body and headers as `search_homes`: `locationId`, `provider`, the first date range, and adult/child guest counts. The first 20 results are compared. Flexible dates, luxury filters, babies, and the raw query string are not sent. A saved search without a `locationId` is skipped and named in the result.

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `saved_search_id` | string | No | — | Saved search `externalId`. Omit to check every loaded saved search. |
| `limit` | number | No | `100` | Number of saved searches to load |

---

### 📋 Account

Read-only account tools return compact JSON by default (`verbose=true` returns the raw upstream payload). All four set MCP `readOnlyHint`.

#### `list_my_exchanges`
Your finalized exchanges on the My Exchanges page (upcoming, ongoing, or past).

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `filter` | string | No | `upcoming` | `upcoming` · `ongoing` · `past` |
| `limit` | number | No | `20` | Page size (1–50) |
| `offset` | number | No | `0` | Pagination offset |
| `verbose` | boolean | No | `false` | Raw `GET /v1/exchanges/user/me` payload |

#### `get_conversation_stats`
Inbox triage counts (unread / unanswered / totals) without loading threads.

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `verbose` | boolean | No | `false` | Raw `GET /v1/conversations/stats/me` payload |

#### `search_conversations`
Keyword search across your conversations.

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `query` | string | **Yes** | — | Search text (1–200 characters) |
| `limit` | number | No | — | Cap normalized hits (1–50) |
| `verbose` | boolean | No | `false` | Raw `POST /v1/conversations/search` payload |

#### `get_home_calendars`
Batch calendar fetch for multiple homes (max 20 IDs). Uses `GET /v1/homes/calendars` when available, otherwise per-home calendar calls.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `home_ids` | string[] | **Yes** | Numeric home IDs (`"12345"`) |
| `verbose` | boolean | No | Raw per-home payloads |

---

### 💬 Messaging

#### `list_conversations`
Your conversation inbox.

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `filter` | string | No | `ALL` | `ALL` · `UNANSWERED` · `ARCHIVED` |
| `limit` | number | No | `20` | Threads to return |
| `after` | string | No | — | Pagination cursor from previous response |

#### `get_conversation`
Extended information about a conversation, including exchange details.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `conversation_id` | string | **Yes** | Conversation ID |

#### `get_messages`
All messages in a conversation thread.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `conversation_id` | string | **Yes** | Conversation ID |

#### `get_exchange_request`
Exchange request details attached to a conversation.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `conversation_id` | string | **Yes** | Conversation ID |

#### `send_message`
Reply in an existing conversation.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `conversation_id` | string | **Yes** | Conversation ID |
| `text` | string | **Yes** | Message text |

#### `start_conversation`
Open a new conversation about a home.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `home_id` | string | **Yes** | The home you're enquiring about |
| `text` | string | **Yes** | Opening message |

#### `pre_approve_exchange`
Pre-approve an exchange request.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `conversation_id` | string | **Yes** | Conversation ID |

#### `archive_conversation`
Archive a conversation.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `conversation_id` | string | **Yes** | Conversation ID |

---

### 👤 Users

#### `get_user_profile`
A member's public profile.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `user_id` | string | **Yes** | Numeric user ID |

#### `get_user_ratings`
Ratings left for a member.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `user_id` | string | **Yes** | Numeric user ID |

#### `get_user_achievements`
Achievements earned by a member.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `user_id` | string | **Yes** | Numeric user ID |

---

## Scripts

| Script | Description |
|--------|-------------|
| `npm run login` | Capture auth session via browser ← start here |
| `npm run mcp` | Start the local MCP server |
| `npm run record` | Full network recorder with HAR capture (API exploration) |
| `npm run analyze` | Analyze a `.har` file → `api-map.json` |
| `npm run build` | Compile TypeScript |
| `npm run check` | Typecheck + lint + tests |

---

## Project layout

```
src/
  login.ts          browser auth capture
  record.ts         full network recorder with HAR output
  analyze.ts        HAR → api-map.json analysis
  api.ts            authenticated HTTP client
  mcp.ts            MCP stdio server
  tools/
    search.ts       10 search & discovery tools
    account.ts      account read tools + normalizers
    messaging.ts    8 messaging tools
    user.ts         3 user tools
docs/
  TOOLS.md          tool manifest (names, hosts, annotations)
```

---

## Roadmap

Tracked as GitHub Issues — upvote or comment to influence priority:

- [#9 Calendar integration](https://github.com/osloer-industries/homeexchange-mcp/issues/9) — query and update availability, surface conflicts across requests
- [#10 Remote MCP](https://github.com/osloer-industries/homeexchange-mcp/issues/10) — hosted endpoint, no local setup required
- [#11 Token expiry detection](https://github.com/osloer-industries/homeexchange-mcp/issues/11) — auto-prompt on 401 *(good first issue)*
- [#12 Saved search alerts](https://github.com/osloer-industries/homeexchange-mcp/issues/12) — notify when new homes match your saved searches

---

## Contributing

Ideas, bug reports, and pull requests are welcome.

**Got a feature idea or found a bug?** [Open an issue](https://github.com/osloer-industries/homeexchange-mcp/issues/new) — describe what you were trying to do and what happened (or didn't).

**Want to contribute code?**

Agents and automated contributors must follow [AGENTS.md](AGENTS.md) (org-wide quality, CI, and pull request rules).

1. Fork the repo and create a branch from `main`
2. Make your changes — keep commits [conventional](https://www.conventionalcommits.org/) (`fix:`, `feat:`, `chore:` etc.)
3. Run `npm run check` locally before you push (typecheck, lint, and tests). Run pre-commit hooks when the repository provides them; never use `--no-verify`.
4. Open a pull request with a conventional title, such as `feat: add calendar filtering` or `fix(api): handle expired sessions`, and link any issues it closes.
5. Resolve merge conflicts by merging `main` into your branch (no force-push). A PR is ready for review when it is up to date, all checks on the current head are green, and there are no unresolved review threads or open SonarCloud issues.

Branch protection should require only the aggregate **`ci-passed`** check on the `CI` workflow. Dependency review and semantic PR title are separate workflows and are not part of `ci-passed`. The former **Typecheck, lint & SonarCloud** job is now **Quality** plus **Analyze**. See [docs/consuming-org-reusables.md](docs/consuming-org-reusables.md) for pins and check names.

**Good first issues** are tagged [`good first issue`](https://github.com/osloer-industries/homeexchange-mcp/labels/good%20first%20issue) — start there if you're new to the codebase.

> Note: This project reverse-engineers a private API. New tools may break if HomeExchange changes their endpoints. Please check existing issues before reporting an API breakage.

---

## Releases

Release Please collects conventional commits on `main` into a release pull request. A maintainer reviews that pull request and merges it when the project is ready to publish. Merging it updates `CHANGELOG.md`, `package.json`, and `package-lock.json`, then creates the version tag and GitHub Release.

Before `1.0.0`, `feat:` and breaking changes increase the minor version, while `fix:`, `perf:`, and `revert:` increase the patch version. Release Please runs through the org osloer-reviewer GitHub App: repository variable `OSLOER_RELEASE_APP_ID` and environment secret `RELEASE_APP_PRIVATE_KEY` on the **`osloer-reviewer`** GitHub Environment (`main` only). That lets release pull requests receive normal required CI checks and scheduled auto-merge for patch/minor bumps. See [docs/consuming-org-reusables.md](docs/consuming-org-reusables.md).

Pull request titles are validated against the Conventional Commits format. Squash merges use the validated title as the commit subject so Release Please can calculate the correct version and changelog entry.

---

## Disclaimer

This is an **unofficial, community project** with no affiliation with HomeExchange SAS.

- Uses your own HomeExchange account credentials, exactly as your browser does
- **Personal, non-commercial use only** — not for scraping, reselling, or commercial exploitation of HomeExchange data
- Subject to [HomeExchange's Terms of Service](https://www.homeexchange.com/en/page/terms)
- The HomeExchange API is private and undocumented — endpoints may change without notice

**The intent is to build a genuinely useful tool for the HomeExchange community, and ideally to partner with HomeExchange to do this officially.** If you work at HomeExchange and are interested in collaborating on a proper integration, please [open an issue](https://github.com/osloer-industries/homeexchange-mcp/issues) or get in touch.

---

## License

[MIT](LICENSE) — personal and non-commercial use.

*HomeExchange® is a registered trademark of HomeExchange SAS. This project is independent and not endorsed by HomeExchange SAS.*
