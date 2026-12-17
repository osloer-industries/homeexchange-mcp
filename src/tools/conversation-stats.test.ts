import { describe, expect, it } from 'vitest';
import { CONVERSATION_STATS_FIXTURE } from '../../test-support/account-tools.fixture';
import { normalizeConversationStatsResponse } from './conversation-stats';

describe('normalizeConversationStatsResponse', () => {
  it('merges nested messages and conversations counters', () => {
    expect(normalizeConversationStatsResponse(CONVERSATION_STATS_FIXTURE, false)).toEqual({
      stats: {
        unread_count: 4,
        unanswered_count: 2,
        total_count: 18,
        archived_count: 5,
      },
    });
  });

  it('returns the raw payload when verbose is true', () => {
    expect(normalizeConversationStatsResponse(CONVERSATION_STATS_FIXTURE, true))
      .toEqual(CONVERSATION_STATS_FIXTURE);
  });
});