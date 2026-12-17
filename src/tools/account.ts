import {
  getConversationStatsArgsSchema,
  normalizeConversationStatsResponse,
} from './conversation-stats';
import {
  normalizeConversationSearchResponse,
  searchConversationsArgsSchema,
} from './conversation-search';
import {
  fetchHomeCalendars,
  getHomeCalendarsArgsSchema,
  normalizeHomeCalendarsResponse,
} from './home-calendars-batch';
import {
  listMyExchangesArgsSchema,
  normalizeMyExchangesResponse,
} from './my-exchanges';
import { READ_ONLY_TOOL_ANNOTATIONS } from './tool-annotations';
import { api, zodTool, type Tool, type ToolArgs } from './tool-common';

export const accountTools: Tool[] = [
  zodTool(
    'list_my_exchanges',
    'List your finalized HomeExchange exchanges (upcoming, ongoing, or past) in a compact agent-friendly shape (set verbose=true for the raw API payload).',
    listMyExchangesArgsSchema,
    READ_ONLY_TOOL_ANNOTATIONS,
  ),
  zodTool(
    'get_conversation_stats',
    'Get inbox triage counts for your account (unread and unanswered conversation totals) without loading full threads.',
    getConversationStatsArgsSchema,
    READ_ONLY_TOOL_ANNOTATIONS,
  ),
  zodTool(
    'search_conversations',
    'Search your conversations by keyword and return compact match summaries (set verbose=true for the raw API payload).',
    searchConversationsArgsSchema,
    READ_ONLY_TOOL_ANNOTATIONS,
  ),
  zodTool(
    'get_home_calendars',
    'Fetch availability calendars for multiple homes in one call (max 20 IDs). Returns compact per-day status by default.',
    getHomeCalendarsArgsSchema,
    READ_ONLY_TOOL_ANNOTATIONS,
  ),
];

export async function handleAccount(name: string, args: ToolArgs): Promise<unknown> {
  switch (name) {
    case 'list_my_exchanges': {
      const { filter, limit, offset, verbose = false } = listMyExchangesArgsSchema.parse(args);
      const payload = await api.get('/v1/exchanges/user/me', {
        filter,
        limit: String(limit),
        offset: String(offset),
      });
      return normalizeMyExchangesResponse(payload, verbose);
    }

    case 'get_conversation_stats': {
      const { verbose = false } = getConversationStatsArgsSchema.parse(args);
      const payload = await api.get('/v1/conversations/stats/me');
      return normalizeConversationStatsResponse(payload, verbose);
    }

    case 'search_conversations': {
      const { query, limit, verbose = false } = searchConversationsArgsSchema.parse(args);
      const payload = await api.post('/v1/conversations/search', { query });
      return normalizeConversationSearchResponse(payload, verbose, limit);
    }

    case 'get_home_calendars': {
      const { home_ids, verbose = false } = getHomeCalendarsArgsSchema.parse(args);
      const calendars = await fetchHomeCalendars(home_ids);
      return normalizeHomeCalendarsResponse(calendars, verbose);
    }

    default:
      throw new Error(`Unknown account tool: ${name}`);
  }
}