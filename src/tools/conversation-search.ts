import { z } from 'zod';
import {
  idString,
  isJsonRecord,
  readString,
  type JsonRecord,
} from './record-access';

export const searchConversationsArgsSchema = z.object({
  query: z.string().min(1).max(200),
  limit: z.number().int().positive().max(50).optional(),
  verbose: z.boolean().optional(),
});

type ConversationRecord = JsonRecord;

const PII_KEY_PATTERN = /(email|phone|address|password|token|content|body|text|message)$/i;

function truncateSnippet(text: string, maxLength = 120): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (compact.length <= maxLength) return compact;
  return `${compact.slice(0, maxLength - 1)}…`;
}

function redactSnippet(value: string | null): string | null {
  if (!value) return null;
  return truncateSnippet(value);
}

function conversationsFromPayload(payload: unknown): ConversationRecord[] {
  if (Array.isArray(payload)) return payload.filter(isJsonRecord);
  if (!isJsonRecord(payload)) return [];

  for (const key of ['conversations', 'items', 'results', 'data']) {
    const value = payload[key];
    if (Array.isArray(value)) return value.filter(isJsonRecord);
  }
  return [];
}

function lastActivityAt(raw: ConversationRecord): string | null {
  return (
    readString(raw, 'updated_at')
    ?? readString(raw, 'last_activity_at')
    ?? readString(raw, 'last_message_at')
  );
}

function snippetFromConversation(raw: ConversationRecord): string | null {
  const preview =
    readString(raw, 'snippet')
    ?? readString(raw, 'preview')
    ?? readString(raw, 'subject');
  if (preview) return redactSnippet(preview);

  const lastMessage = raw['last_message'];
  if (isJsonRecord(lastMessage)) {
    const text = readString(lastMessage, 'text') ?? readString(lastMessage, 'preview');
    if (text) return redactSnippet(text);
  }
  return null;
}

type CompactConversationSearchHit = {
  exchange_status: string | null;
  id: string;
  last_activity_at: string | null;
  snippet: string | null;
  unread: boolean | null;
};

function compactConversationSearchHit(raw: ConversationRecord): CompactConversationSearchHit {
  const unreadValue = raw['unread'] ?? raw['has_unread'] ?? raw['is_unread'];
  let unread: boolean | null = null;
  if (typeof unreadValue === 'boolean') unread = unreadValue;
  if (typeof unreadValue === 'number') unread = unreadValue > 0;

  return {
    id: idString(raw['id']) ?? idString(raw['conversation_id']) ?? 'unknown',
    unread,
    last_activity_at: lastActivityAt(raw),
    exchange_status: readString(raw, 'exchange_status') ?? readString(raw, 'status'),
    snippet: snippetFromConversation(raw),
  };
}

export function normalizeConversationSearchResponse(
  payload: unknown,
  verbose: boolean,
  limit?: number,
): unknown {
  if (verbose) return payload;

  let conversations = conversationsFromPayload(payload).map((item) => compactConversationSearchHit(item));
  if (limit !== undefined) {
    conversations = conversations.slice(0, limit);
  }

  const warnings: string[] = [];
  if (conversations.length === 0 && payload !== null && payload !== undefined) {
    warnings.push('No conversations matched the search query in the normalized payload.');
  }

  const strippedPayload = isJsonRecord(payload) ? stripObviousPiiKeys(payload) : payload;

  return {
    query_echo: isJsonRecord(strippedPayload) ? readString(strippedPayload, 'query') : null,
    conversations,
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

function stripObviousPiiKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((entry) => stripObviousPiiKeys(entry));
  if (!isJsonRecord(value)) return value;

  const next: ConversationRecord = {};
  for (const [key, entry] of Object.entries(value)) {
    if (PII_KEY_PATTERN.test(key)) continue;
    next[key] = stripObviousPiiKeys(entry);
  }
  return next;
}