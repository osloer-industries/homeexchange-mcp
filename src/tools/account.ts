import { normalizeDiscoverHomesResponse } from './home-card';
import { fetchListWishlists, listWishlistsArgsSchema } from './favorites';
import {
  idString,
  isJsonRecord,
  nestedRecord,
  readBoolean,
  readNumber,
  readString,
  readStringFromKeys,
  type JsonRecord,
} from './record-access';
import { clampLimit, clampPage } from './pagination';
import { api, z, zodTool, type Tool, type ToolArgs } from './tool-common';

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

export const accountTools: Tool[] = [
  zodTool(
    'list_wishlists',
    'List your favorite folders (wishlists) with compact summaries (set verbose=true for the raw API payload).',
    listWishlistsArgsSchema,
  ),
  zodTool(
    'list_they_love_my_home_folders',
    'List your homes that have been favorited by others, with titles and counts context (set verbose=true for raw data).',
    verboseArgsSchema,
  ),
  zodTool(
    'list_they_love_my_home_counts',
    'Get how many members have favorited each of your homes.',
    verboseArgsSchema,
  ),
  zodTool(
    'list_homes_that_favorited_mine',
    'List homes whose owners favorited one of your listings (compact home summaries; verbose=true for raw homecards).',
    homeIdPaginationArgs,
  ),
  zodTool(
    'get_saved_search_homes',
    'Fetch homes currently matching a saved search (compact summaries; verbose=true for the raw API payload).',
    savedSearchHomesArgs,
  ),
  zodTool(
    'get_guestpoints_balance',
    'Get your GuestPoints balance, expiring rewards, and next achievement steps.',
    verboseArgsSchema,
  ),
  zodTool(
    'get_dashboard_banner',
    'Get the actionable dashboard notification banner (if any), such as a pending exchange action.',
    verboseArgsSchema,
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

function readNumberFromKeys(record: JsonRecord, keys: readonly string[]): number | null {
  for (const key of keys) {
    const value = readNumber(record, key);
    if (value !== null) return value;
  }
  return null;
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

export async function handleAccount(name: string, args: ToolArgs): Promise<unknown> {
  switch (name) {
    case 'list_wishlists':
      return fetchListWishlists(args);

    case 'list_they_love_my_home_folders': {
      const { verbose = false } = verboseArgsSchema.parse(args);
      const payload = await api.bff('/they-love-my-home/folders');
      return normalizeTheyLoveFolders(payload, verbose);
    }

    case 'list_they_love_my_home_counts': {
      const { verbose = false } = verboseArgsSchema.parse(args);
      const payload = await api.bff('/they-love-my-home/folder-counts');
      return normalizeTheyLoveCounts(payload, verbose);
    }

    case 'list_homes_that_favorited_mine': {
      const parsed = homeIdPaginationArgs.parse(args);
      const limit = clampLimit(parsed.limit, 20, 100);
      const page = clampPage(parsed.page);
      const payload = await api.bff(`/favorites/homes/${parsed.home_id}/homecards`, {
        page: String(page),
        limit: String(limit),
      });
      return normalizeDiscoverHomesResponse(payload, 'homecards', parsed.verbose ?? false);
    }

    case 'get_saved_search_homes': {
      const parsed = savedSearchHomesArgs.parse(args);
      const limit = clampLimit(parsed.limit, 20, 100);
      const page = clampPage(parsed.page);
      const payload = await api.bff(`/search/saved-searches/${parsed.search_id}/homes`, {
        page: String(page),
        limit: String(limit),
      });
      return normalizeDiscoverHomesResponse(payload, 'homes', parsed.verbose ?? false);
    }

    case 'get_guestpoints_balance': {
      const { verbose = false } = verboseArgsSchema.parse(args);
      const [navigation, achievements] = await Promise.all([
        api.bff('/navigation-bar/guestpoints'),
        api.get('/v1/transfer/achievements'),
      ]);
      return normalizeGuestPointsResponse(navigation, achievements, verbose);
    }

    case 'get_dashboard_banner': {
      const { verbose = false } = verboseArgsSchema.parse(args);
      const payload = await api.get('/v1/notification/headband');
      return normalizeDashboardBanner(payload, verbose);
    }

    default:
      throw new Error(`Unknown account tool: ${name}`);
  }
}