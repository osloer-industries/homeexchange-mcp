/**
 * Synthetic API shapes for account read-only tools (no real account data).
 */

export const MY_EXCHANGES_FIXTURE = {
  total_count: 2,
  offset: 0,
  limit: 20,
  exchanges: [
    {
      id: 88_001,
      conversation_id: 55_001,
      status: 3,
      status_label: 'finalized',
      exchange_type: 'GuestPoints',
      start_date: '2026-07-01',
      end_date: '2026-07-10',
      guest_home_id: 9_010_001,
      host_home_id: 9_020_002,
      nights: 9,
      guestpoint_total: 135,
      partner: {
        id: 42_001,
        first_name: 'Jean',
        email: 'partner@example.test',
        phone: '+33000000099',
      },
    },
  ],
} as const;

export const CONVERSATION_STATS_FIXTURE = {
  messages: { unread_count: 4 },
  conversations: { unanswered_count: 2, total_count: 18, archived_count: 5 },
} as const;

export const CONVERSATION_SEARCH_FIXTURE = {
  conversations: [
    {
      id: 77_001,
      unread: true,
      updated_at: '2026-12-01T10:00:00+00:00',
      exchange_status: 'preapproved',
      last_message: {
        text: 'Looking forward to hosting you in Lisbon.',
        body: 'full body should not leak',
      },
    },
  ],
} as const;

export const HOME_CALENDAR_BATCH_FIXTURE = {
  calendars: [
    {
      home_id: 9_010_001,
      days: [
        { date: '2026-07-01', status: 'blocked' },
        { date: '2026-07-02', status: 'available' },
      ],
    },
  ],
} as const;