import {
  getConversationStatsArgsSchema,
  normalizeConversationStatsResponse,
} from './conversation-stats';
import {
  normalizeConversationSearchResponse,
  searchConversationsArgsSchema,
} from './conversation-search';
import { fetchListWishlists, listWishlistsArgsSchema } from './favorites';
import {
  fetchHomeCalendars,
  getHomeCalendarsArgsSchema,
  normalizeHomeCalendarsResponse,
} from './home-calendars-batch';
import { normalizeDiscoverHomesResponse } from './home-card';
import {
  listMyExchangesArgsSchema,
  normalizeMyExchangesResponse,
} from './my-exchanges';
import { clampLimit, clampPage } from './pagination';
import {
  idString,
  isJsonRecord,
  nestedRecord,
  readBoolean,
  readNumber,
  readNumberFromKeys,
  readString,
  readStringFromKeys,
  type JsonRecord,
} from './record-access';
import { READ_ONLY_TOOL_ANNOTATIONS } from './tool-annotations';
import { api, z, zodTool, type ToolArgs, type ZodRegisteredTool } from './tool-common';

const verboseArgsSchema = z.object({ verbose: z.boolean().optional() });

const paginationVerboseArgsSchema = verboseArgsSchema.extend({
  limit: z.number().optional(),
  page: z.number().optional(),
});

const homeIdPaginationArgs = paginationVerboseArgsSchema.extend({
  home_id: z.string().min(1),
});

const savedSearchHomesArgs = paginationVerboseArgsSchema.extend({
  search_id: z.string().min(1),
});

export const accountTools: ZodRegisteredTool[] = [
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
  zodTool(
    'list_wishlists',
    'List your favorite folders (wishlists) with compact summaries (set verbose=true for the raw API payload).',
    listWishlistsArgsSchema,
    READ_ONLY_TOOL_ANNOTATIONS,
  ),
  zodTool(
    'list_they_love_my_home_folders',
    'List your homes that have been favorited by others, with titles and counts context (set verbose=true for raw data).',
    verboseArgsSchema,
    READ_ONLY_TOOL_ANNOTATIONS,
  ),
  zodTool(
    'list_they_love_my_home_counts',
    'Get how many members have favorited each of your homes.',
    verboseArgsSchema,
    READ_ONLY_TOOL_ANNOTATIONS,
  ),
  zodTool(
    'list_homes_that_favorited_mine',
    'List homes whose owners favorited one of your listings (compact home summaries; verbose=true for raw homecards).',
    homeIdPaginationArgs,
    READ_ONLY_TOOL_ANNOTATIONS,
  ),
  zodTool(
    'get_saved_search_homes',
    'Fetch homes currently matching a saved search (compact summaries; verbose=true for the raw API payload).',
    savedSearchHomesArgs,
    READ_ONLY_TOOL_ANNOTATIONS,
  ),
  zodTool(
    'get_guestpoints_balance',
    'Get your GuestPoints balance, expiring rewards, and next achievement steps.',
    verboseArgsSchema,
    READ_ONLY_TOOL_ANNOTATIONS,
  ),
  zodTool(
    'get_dashboard_banner',
    'Get the actionable dashboard notification banner (if any), such as a pending exchange action.',
    verboseArgsSchema,
    READ_ONLY_TOOL_ANNOTATIONS,
  ),
];

function compactTheyLoveFolder(record: JsonRecord) {
  return {
    home_id: idString(record['homeId']) ?? idString(record['home_id']) ?? 'unknown',
    title: readString(record, 'title'),
    image_url: readStringFromKeys(record, ['imageUrl', 'image_url']),
    is_offline: readBoolean(record, 'isOffline') ?? readBoolean(record, 'is_offline'),
  };
}

function compactTheyLoveCount(record: JsonRecord) {
  return {
    home_id: idString(record['homeId']) ?? idString(record['home_id']) ?? 'unknown',
    count: readNumber(record, 'count'),
  };
}

export function normalizeTheyLoveFolders(payload: unknown, verbose: boolean): unknown {
  if (verbose) return payload;
  const folders = isJsonRecord(payload) && Array.isArray(payload['folders'])
    ? payload['folders'].filter(isJsonRecord)
    : [];
  return { folders: folders.map((row) => compactTheyLoveFolder(row)) };
}

export function normalizeTheyLoveCounts(payload: unknown, verbose: boolean): unknown {
  if (verbose) return payload;
  const counts = isJsonRecord(payload) && Array.isArray(payload['counts'])
    ? payload['counts'].filter(isJsonRecord)
    : [];
  return { counts: counts.map((row) => compactTheyLoveCount(row)) };
}

export function normalizeGuestPointsResponse(
  navigationPayload: unknown,
  achievementsPayload: unknown,
  verbose: boolean,
): unknown {
  if (verbose) {
    return { navigation: navigationPayload, achievements: achievementsPayload };
  }

  const nav = isJsonRecord(navigationPayload) ? navigationPayload : {};
  const achievements = isJsonRecord(achievementsPayload) ? achievementsPayload : {};

  const navAchievements = Array.isArray(nav['achievements'])
    ? nav['achievements'].filter(isJsonRecord).map((row) => ({
        step: readString(row, 'step'),
        value: readNumber(row, 'value'),
      }))
    : [];

  const nextSteps = Array.isArray(achievements['next_steps'])
    ? achievements['next_steps'].filter(isJsonRecord).map((row) => ({
        value: readNumber(row, 'value'),
        step: readStringFromKeys(row, ['step_translated', 'step']),
        link: readStringFromKeys(row, ['step_link', 'link']),
      }))
    : [];

  const expiringReward = nestedRecord(nav, 'expiringReward') ?? nestedRecord(nav, 'expiring_reward');

  return {
    balance: readNumber(nav, 'balance') ?? readNumber(achievements, 'gp_balance'),
    achievements_title: readStringFromKeys(nav, ['achievementsTitle', 'achievements_title']),
    navigation_achievements: navAchievements,
    expiring_reward: expiringReward
      ? {
          status: readStringFromKeys(expiringReward, ['status']),
          gp_to_expire: readNumberFromKeys(achievements, ['gp_reward_balance_to_expire']),
        }
      : {
          status: null,
          gp_to_expire: readNumber(achievements, 'gp_reward_balance_to_expire'),
        },
    latest_subscription_reward: readStringFromKeys(achievements, ['latest_subscription_reward']),
    next_steps: nextSteps,
    show_gp_intro: readBoolean(nav, 'showGpIntro') ?? readBoolean(nav, 'show_gp_intro'),
  };
}

export function normalizeDashboardBanner(payload: unknown, verbose: boolean): unknown {
  if (verbose) return payload;
  if (payload === null || payload === undefined) {
    return { active: false, banner: null };
  }
  if (!isJsonRecord(payload)) {
    return { active: false, banner: null };
  }
  const type = readString(payload, 'type');
  if (!type) {
    return { active: false, banner: null };
  }
  const params = nestedRecord(payload, 'params');
  const compactParams: JsonRecord = {};
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        compactParams[key] = value;
      }
    }
  }
  return {
    active: true,
    banner: {
      type,
      params: Object.keys(compactParams).length > 0 ? compactParams : null,
    },
  };
}

async function listMyExchanges(args: ToolArgs): Promise<unknown> {
  const { filter, limit, offset, verbose = false } = listMyExchangesArgsSchema.parse(args);
  const payload = await api.get('/v1/exchanges/user/me', {
    filter,
    limit: String(limit),
    offset: String(offset),
  });
  return normalizeMyExchangesResponse(payload, verbose);
}

async function getConversationStats(args: ToolArgs): Promise<unknown> {
  const { verbose = false } = getConversationStatsArgsSchema.parse(args);
  const payload = await api.get('/v1/conversations/stats/me');
  return normalizeConversationStatsResponse(payload, verbose);
}

async function searchConversations(args: ToolArgs): Promise<unknown> {
  const { query, limit, verbose = false } = searchConversationsArgsSchema.parse(args);
  const payload = await api.post('/v1/conversations/search', { query });
  return normalizeConversationSearchResponse(payload, verbose, limit);
}

async function getHomeCalendars(args: ToolArgs): Promise<unknown> {
  const { home_ids, verbose = false } = getHomeCalendarsArgsSchema.parse(args);
  const calendars = await fetchHomeCalendars(home_ids);
  return normalizeHomeCalendarsResponse(calendars, verbose);
}

async function listTheyLoveMyHomeFolders(args: ToolArgs): Promise<unknown> {
  const { verbose = false } = verboseArgsSchema.parse(args);
  const payload = await api.bff('/they-love-my-home/folders');
  return normalizeTheyLoveFolders(payload, verbose);
}

async function listTheyLoveMyHomeCounts(args: ToolArgs): Promise<unknown> {
  const { verbose = false } = verboseArgsSchema.parse(args);
  const payload = await api.bff('/they-love-my-home/folder-counts');
  return normalizeTheyLoveCounts(payload, verbose);
}

async function listHomesThatFavoritedMine(args: ToolArgs): Promise<unknown> {
  const parsed = homeIdPaginationArgs.parse(args);
  const limit = clampLimit(parsed.limit, 20, 100);
  const page = clampPage(parsed.page);
  const payload = await api.bff(`/favorites/homes/${parsed.home_id}/homecards`, {
    page: String(page),
    limit: String(limit),
  });
  return normalizeDiscoverHomesResponse(payload, 'homecards', parsed.verbose ?? false);
}

async function getSavedSearchHomes(args: ToolArgs): Promise<unknown> {
  const parsed = savedSearchHomesArgs.parse(args);
  const limit = clampLimit(parsed.limit, 20, 100);
  const page = clampPage(parsed.page);
  const payload = await api.bff(`/search/saved-searches/${parsed.search_id}/homes`, {
    page: String(page),
    limit: String(limit),
  });
  return normalizeDiscoverHomesResponse(payload, 'homes', parsed.verbose ?? false);
}

async function getGuestpointsBalance(args: ToolArgs): Promise<unknown> {
  const { verbose = false } = verboseArgsSchema.parse(args);
  const [navigation, achievements] = await Promise.all([
    api.bff('/navigation-bar/guestpoints'),
    api.get('/v1/transfer/achievements'),
  ]);
  return normalizeGuestPointsResponse(navigation, achievements, verbose);
}

async function getDashboardBanner(args: ToolArgs): Promise<unknown> {
  const { verbose = false } = verboseArgsSchema.parse(args);
  const payload = await api.get('/v1/notification/headband');
  return normalizeDashboardBanner(payload, verbose);
}

const accountHandlers: Record<string, (args: ToolArgs) => Promise<unknown>> = {
  list_my_exchanges: listMyExchanges,
  get_conversation_stats: getConversationStats,
  search_conversations: searchConversations,
  get_home_calendars: getHomeCalendars,
  list_wishlists: fetchListWishlists,
  list_they_love_my_home_folders: listTheyLoveMyHomeFolders,
  list_they_love_my_home_counts: listTheyLoveMyHomeCounts,
  list_homes_that_favorited_mine: listHomesThatFavoritedMine,
  get_saved_search_homes: getSavedSearchHomes,
  get_guestpoints_balance: getGuestpointsBalance,
  get_dashboard_banner: getDashboardBanner,
};

export async function handleAccount(name: string, args: ToolArgs): Promise<unknown> {
  const handler = accountHandlers[name];
  if (!handler) throw new Error(`Unknown account tool: ${name}`);
  return handler(args);
}