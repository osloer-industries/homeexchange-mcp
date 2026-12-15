import { z } from 'zod';
import {
  CALENDAR_STATUS_LABEL_DOCUMENTATION,
  describeCalendarStatus,
  describeHomeStatus,
  HOME_STATUS_LABEL_DOCUMENTATION,
} from '../domain/home-listing-status';

const homeRecordSchema = z.object({
  address: z.string().optional(),
  bedrooms: z.number().optional(),
  calendar_status: z.number().optional(),
  calendar_updated_at: z.string().optional(),
  capacity: z.number().optional(),
  city: z.string().optional(),
  country: z.string().optional(),
  descriptions: z.unknown().optional(),
  guestpoint: z.number().optional(),
  guestpoints_per_night: z.number().optional(),
  id: z.union([z.string(), z.number()]).optional(),
  images: z.unknown().optional(),
  min_nights: z.number().optional(),
  status: z.number().optional(),
  title: z.string().optional(),
  updated_at: z.string().optional(),
  user: z.unknown().optional(),
  url: z.string().optional(),
}).catchall(z.unknown());

const homesResponseSchema = z.union([
  z.array(homeRecordSchema),
  z.object({ homes: z.array(homeRecordSchema).optional() }).catchall(z.unknown()),
]);

export type CompactHomeListing = {
  bedrooms: number | null;
  calendar_status: ReturnType<typeof describeCalendarStatus>;
  calendar_updated_at: string | null;
  capacity: number | null;
  city: string | null;
  country: string | null;
  guestpoints_per_night: number | null;
  id: string;
  min_nights: number | null;
  status: ReturnType<typeof describeHomeStatus>;
  title: string | null;
  url: string | null;
};

function homeId(raw: z.infer<typeof homeRecordSchema>): string {
  const id = raw.id;
  if (typeof id === 'string' || typeof id === 'number') return String(id);
  return 'unknown';
}

function guestpointsPerNight(raw: z.infer<typeof homeRecordSchema>): number | null {
  const value = raw.guestpoints_per_night ?? raw.guestpoint;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function listingUrl(id: string, existing?: string): string | null {
  if (existing && existing.startsWith('https://')) return existing;
  if (id === 'unknown') return null;
  return `https://www.homeexchange.com/en/home/${id}`;
}

export function compactHomeListing(raw: z.infer<typeof homeRecordSchema>): CompactHomeListing {
  const id = homeId(raw);
  return {
    id,
    title: raw.title ?? null,
    city: raw.city ?? null,
    country: raw.country ?? null,
    capacity: typeof raw.capacity === 'number' ? raw.capacity : null,
    bedrooms: typeof raw.bedrooms === 'number' ? raw.bedrooms : null,
    guestpoints_per_night: guestpointsPerNight(raw),
    status: describeHomeStatus(raw.status),
    calendar_status: describeCalendarStatus(raw.calendar_status),
    min_nights: typeof raw.min_nights === 'number' ? raw.min_nights : null,
    calendar_updated_at: raw.calendar_updated_at ?? raw.updated_at ?? null,
    url: listingUrl(id, raw.url),
  };
}

export function normalizeMyHomesResponse(payload: unknown, verbose: boolean): unknown {
  if (verbose) {
    return payload;
  }
  const parsed = homesResponseSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      homes: [],
      status_labels: HOME_STATUS_LABEL_DOCUMENTATION,
      calendar_status_labels: CALENDAR_STATUS_LABEL_DOCUMENTATION,
    };
  }
  const homes = Array.isArray(parsed.data) ? parsed.data : (parsed.data.homes ?? []);
  return {
    homes: homes.map((home) => compactHomeListing(home)),
    status_labels: HOME_STATUS_LABEL_DOCUMENTATION,
    calendar_status_labels: CALENDAR_STATUS_LABEL_DOCUMENTATION,
  };
}

export const listMyHomesArgsSchema = z.object({
  verbose: z.boolean().optional(),
});