import { z } from 'zod';
import {
  isJsonRecord,
  nestedRecord,
  readNumber,
  type JsonRecord,
} from './record-access';

export const getConversationStatsArgsSchema = z.object({
  verbose: z.boolean().optional(),
});

function firstNumber(record: JsonRecord, keys: readonly string[]): number | null {
  for (const key of keys) {
    const value = readNumber(record, key);
    if (value !== null) return value;
  }
  return null;
}

function statsRoot(payload: unknown): JsonRecord {
  if (!isJsonRecord(payload)) return {};
  const messages = nestedRecord(payload, 'messages');
  const conversations = nestedRecord(payload, 'conversations');
  return { ...payload, ...messages, ...conversations };
}

type CompactConversationStats = {
  archived_count: number | null;
  total_count: number | null;
  unanswered_count: number | null;
  unread_count: number | null;
};

function compactConversationStats(payload: unknown): CompactConversationStats {
  const root = statsRoot(payload);
  return {
    unread_count: firstNumber(root, ['unread_count', 'unreadCount', 'unread', 'messages_unread']),
    unanswered_count: firstNumber(root, ['unanswered_count', 'unansweredCount', 'unanswered']),
    total_count: firstNumber(root, ['total_count', 'totalCount', 'total', 'conversations_total']),
    archived_count: firstNumber(root, ['archived_count', 'archivedCount', 'archived']),
  };
}

export function normalizeConversationStatsResponse(payload: unknown, verbose: boolean): unknown {
  if (verbose) return payload;
  return {
    stats: compactConversationStats(payload),
  };
}