import { describe, expect, it } from 'vitest';
import { calendarStatusCode, describeCalendarStatus } from './home-listing-status';

describe('describeCalendarStatus', () => {
  it('reads numeric codes from object fields and numeric strings', () => {
    expect(calendarStatusCode({ status: '1' })).toBe(1);
    expect(describeCalendarStatus({ status: '2' })).toEqual({ code: 2, label: 'synced' });
  });

  it('falls back to API-provided labels when no code is present', () => {
    expect(describeCalendarStatus({ label: 'Awaiting setup' })).toEqual({
      code: null,
      label: 'Awaiting setup',
    });
  });
});