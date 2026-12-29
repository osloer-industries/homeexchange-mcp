import { describe, expect, it } from 'vitest';
import { MY_EXCHANGES_FIXTURE } from '../../test-support/account-tools.fixture';
import { compactExchange, normalizeMyExchangesResponse } from './my-exchanges';

describe('normalizeMyExchangesResponse', () => {
  it('maps exchanges without partner PII fields', () => {
    const exchange = MY_EXCHANGES_FIXTURE.exchanges[0];
    const compact = normalizeMyExchangesResponse(MY_EXCHANGES_FIXTURE, false);
    expect(compact).toMatchObject({
      exchanges: [compactExchange(exchange)],
    });
    expect(JSON.stringify(compact)).not.toContain('partner@example.test');
  });

  it('accepts top-level arrays and nested data.exchanges lists', () => {
    const arrayPayload = [MY_EXCHANGES_FIXTURE.exchanges[0]];
    expect(normalizeMyExchangesResponse(arrayPayload, false)).toMatchObject({
      exchanges: [{ id: '88001' }],
    });
    expect(
      normalizeMyExchangesResponse({ data: { exchanges: arrayPayload } }, false),
    ).toMatchObject({ exchanges: [{ id: '88001' }] });
  });

  it('reads home ids from homes[] role entries', () => {
    const compact = compactExchange({
      id: 1,
      homes: [
        { role: 'guest', home: { id: 11 } },
        { role: 'host', home: { id: 22 } },
      ],
    });
    expect(compact).toMatchObject({ guest_home_id: '11', host_home_id: '22' });
  });

  it('reads partner user id from users[] when partner is absent', () => {
    const compact = compactExchange({
      id: 2,
      users: [{ id: 99, first_name: 'Hidden' }],
    });
    expect(compact.partner_user_id).toBe('99');
    expect(JSON.stringify(compact)).not.toContain('Hidden');
  });

  it('returns verbose payloads unchanged', () => {
    const payload = { exchanges: [] };
    expect(normalizeMyExchangesResponse(payload, true)).toBe(payload);
  });

  it('surfaces a warning when no exchanges can be parsed', () => {
    expect(normalizeMyExchangesResponse({ foo: 'bar' }, false)).toMatchObject({
      exchanges: [],
      warnings: [expect.stringMatching(/No exchange objects/)],
    });
  });
});