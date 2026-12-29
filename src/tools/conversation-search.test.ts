import { describe, expect, it } from 'vitest';
import { CONVERSATION_SEARCH_FIXTURE } from '../../test-support/account-tools.fixture';
import { normalizeConversationSearchResponse } from './conversation-search';

describe('normalizeConversationSearchResponse', () => {
  it('limits results and strips message bodies from snippets', () => {
    const result = normalizeConversationSearchResponse(CONVERSATION_SEARCH_FIXTURE, false, 1);
    expect(result).toMatchObject({
      conversations: [{ id: '77001', snippet: expect.stringMatching(/Lisbon/) }],
    });
    expect(JSON.stringify(result)).not.toContain('full body should not leak');
  });

  it('returns the raw payload when verbose is true', () => {
    expect(normalizeConversationSearchResponse(CONVERSATION_SEARCH_FIXTURE, true))
      .toEqual(CONVERSATION_SEARCH_FIXTURE);
  });

  it('treats numeric unread flags as booleans', () => {
    const result = normalizeConversationSearchResponse({
      conversations: [{ id: 1, unread: 2, preview: 'Ping' }],
    }, false);
    expect(result).toMatchObject({ conversations: [{ id: '1', unread: true }] });
  });
});