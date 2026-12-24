import { clampLimit, clampPage } from './pagination';
import { api, z } from './tool-common';
import {
  compactDiscoverHome,
  discoverHomesFromPayload,
  paginationFromPayload,
  type CompactDiscoverHome,
} from './home-card';
import {
  idString,
  isJsonRecord,
  nestedRecord,
  readNumber,
  readString,
  readStringFromKeys,
  type JsonRecord,
} from './record-access';

export const listFavoritesArgsSchema = z.object({
  limit: z.number().optional(),
  page: z.number().optional(),
  verbose: z.boolean().optional(),
  wishlist_id: z.string().optional(),
});

function wishlistIdFromFavorite(record: JsonRecord): string | null {
  return (
    idString(record['wishlistId'])
    ?? idString(record['wishlist_id'])
    ?? idString(record['folderId'])
    ?? idString(record['folder_id'])
    ?? idString(nestedRecord(record, 'wishlist')?.['id'])
  );
}

function compactFavorite(record: JsonRecord): CompactDiscoverHome & {
  favorite_id: string | null;
  wishlist_id: string | null;
} {
  const home = nestedRecord(record, 'home') ?? nestedRecord(record, 'homecard') ?? record;
  const summary = compactDiscoverHome(home);
  return {
    ...summary,
    favorite_id: idString(record['id']) ?? idString(record['favorite_id']),
    wishlist_id: wishlistIdFromFavorite(record),
  };
}

function favoritesFromPayload(payload: unknown): JsonRecord[] {
  const fromHomes = discoverHomesFromPayload(payload, 'favorites');
  if (fromHomes.length > 0) return fromHomes;
  if (Array.isArray(payload)) return payload.filter(isJsonRecord);
  if (isJsonRecord(payload) && Array.isArray(payload['data'])) {
    return payload['data'].filter(isJsonRecord);
  }
  return [];
}

export function normalizeListFavoritesResponse(payload: unknown, verbose: boolean): unknown {
  if (verbose) return payload;
  const favorites = favoritesFromPayload(payload);
  const { page, total } = paginationFromPayload(payload);
  return {
    favorites: favorites.map((item) => compactFavorite(item)),
    total: total ?? favorites.length,
    page,
  };
}

export async function handleListFavorites(args: Record<string, unknown>): Promise<unknown> {
  const parsed = listFavoritesArgsSchema.parse(args);
  const limit = clampLimit(parsed.limit, 20, 100);
  const page = clampPage(parsed.page);
  const params: Record<string, string> = {
    page: String(page),
    limit: String(limit),
    format: 'full',
  };
  if (parsed.wishlist_id) {
    params['wishlistId'] = parsed.wishlist_id;
  }
  const payload = await api.bff('/favorites', params);
  return normalizeListFavoritesResponse(payload, parsed.verbose ?? false);
}

export const listWishlistsArgsSchema = z.object({
  limit: z.number().optional(),
  page: z.number().optional(),
  verbose: z.boolean().optional(),
});

function compactWishlist(record: JsonRecord) {
  return {
    id: idString(record['id']) ?? 'unknown',
    title: readString(record, 'title'),
    created_at: readStringFromKeys(record, ['createdAt', 'created_at']),
    updated_at: readStringFromKeys(record, ['updatedAt', 'updated_at']),
    inquiries: readNumber(record, 'inquiries'),
  };
}

export function normalizeWishlistsResponse(payload: unknown, verbose: boolean): unknown {
  if (verbose) return payload;
  let rows: JsonRecord[] = [];
  if (isJsonRecord(payload) && Array.isArray(payload['data'])) {
    rows = payload['data'].filter(isJsonRecord);
  } else if (Array.isArray(payload)) {
    rows = payload.filter(isJsonRecord);
  }
  const { page, total } = paginationFromPayload(payload);
  return {
    wishlists: rows.map((row) => compactWishlist(row)),
    total: total ?? rows.length,
    page,
  };
}

export async function fetchListWishlists(args: Record<string, unknown>): Promise<unknown> {
  const parsed = listWishlistsArgsSchema.parse(args);
  const limit = clampLimit(parsed.limit, 50, 100);
  const page = clampPage(parsed.page);
  const payload = await api.bff('/wishlists', { page: String(page), limit: String(limit) });
  return normalizeWishlistsResponse(payload, parsed.verbose ?? false);
}