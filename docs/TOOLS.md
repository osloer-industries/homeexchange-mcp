# HomeExchange MCP — Tool manifest

This file mirrors the tools registered by `dist/mcp.js`. Read-only tools expose MCP `readOnlyHint: true`.

| Tool | Host | Method / path | Notes |
| ------ | ------ | ------------- | ----- |
| `search_homes` | BFF | `POST /search/homes` | read-only |
| `get_home` | BFF | `GET /homes/:id` | read-only |
| `get_home_calendar` | API | `GET /v1/homes/:id/calendar` | read-only |
| `get_recommendations` | BFF | `POST /search/recommendation` | read-only |
| `list_my_homes` | BFF | `GET /v1/homes/me` | read-only; compact default |
| `list_favorites` | BFF | `GET /favorites` | read-only |
| `add_favorite` | BFF | `POST /favorites` | write |
| `remove_favorite` | BFF | `DELETE /favorites/:id` | write |
| `list_saved_searches` | BFF | `GET /search/saved-searches` | read-only |
| `check_saved_search_alerts` | BFF | `GET /search/saved-searches` + `POST /search/homes` | local snapshot file; no MCP `readOnlyHint` |
| `list_wishlists` | BFF | `GET /wishlists` | read-only |
| `list_they_love_my_home_folders` | BFF | `GET /they-love-my-home/folders` | read-only |
| `list_they_love_my_home_counts` | BFF | `GET /they-love-my-home/folder-counts` | read-only |
| `list_homes_that_favorited_mine` | BFF | `GET /favorites/homes/:home_id/homecards` | read-only |
| `get_saved_search_homes` | BFF | `GET /search/saved-searches/:search_id/homes` | read-only |
| `get_guestpoints_balance` | BFF+API | `GET /navigation-bar/guestpoints` + `GET /v1/transfer/achievements` | read-only |
| `get_dashboard_banner` | API | `GET /v1/notification/headband` | read-only |
| `list_my_exchanges` | API | `GET /v1/exchanges/user/me` | read-only; `filter`, `limit`, `offset` |
| `get_conversation_stats` | API | `GET /v1/conversations/stats/me` | read-only |
| `search_conversations` | API | `POST /v1/conversations/search` | read-only; body `{ query }` |
| `get_home_calendars` | API | `GET /v1/homes/calendars?homeIds=` (+ fallback `GET /v1/homes/:id/calendar`) | read-only; max 20 IDs |
| `list_conversations` | BFF | `GET /v3/conversations/me` | read-only |
| `get_conversation` | BFF | `GET /v3/conversations/me/:id` | read-only |
| `get_exchange_request` | BFF | `GET /exchange/v2/:conversation_id` | read-only |
| `get_messages` | BFF | `GET /v3/messages` | read-only |
| `send_message` | BFF | `POST /v1/messages` | write |
| `start_conversation` | BFF | `POST /v3/conversations` | write |
| `pre_approve_exchange` | BFF | `PATCH /exchange/:id/pre-approve` | write |
| `archive_conversation` | BFF | `PATCH /v1/conversations/:id/archive` | write |
| `get_user_profile` | API | `GET /v1/users/:id` | read-only |
| `get_user_achievements` | API | `GET /v1/achievement/:id` | read-only |
| `get_user_ratings` | API | `GET /v1/ratings/:id` | read-only |
| `get_user_response_time` | API | `GET /v1/users/:id/response/time` | read-only |

## Origins

- **API** — `https://api.homeexchange.com`
- **BFF** — `https://bff.homeexchange.com`

Session cookies and bearer tokens are sent only to these origins (see `src/security.ts`).
