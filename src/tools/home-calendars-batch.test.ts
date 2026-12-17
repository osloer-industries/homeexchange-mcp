import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  compactHomeCalendar,
  fetchHomeCalendars,
  normalizeHomeCalendarsResponse,
} from './home-calendars-batch';

const apiMock = vi.hoisted(() => ({
  get: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}));

vi.mock('./tool-common', () => ({ api: apiMock }));

describe('home-calendars-batch normalizers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('summarizes calendar days in compact mode', () => {
    const summary = compactHomeCalendar('9', {
      calendar: [
        { date: '2026-01-01', status: 'blocked' },
        { date: '2026-01-02', type: 'open' },
      ],
    });
    expect(summary).toEqual({
      home_id: '9',
      day_count: 2,
      days: [
        { date: '2026-01-01', status: 'blocked' },
        { date: '2026-01-02', status: 'open' },
      ],
    });
  });

  it('preserves per-home errors in compact output', () => {
    const result = normalizeHomeCalendarsResponse({
      '1': { error: 'not found' },
    }, false);
    expect(result).toEqual({ calendars: { '1': { error: 'not found' } } });
  });

  it('reads numeric-keyed batch payloads from the calendars endpoint', async () => {
    apiMock.get.mockResolvedValueOnce({
      '42': { calendar: [{ date: '2026-02-01', status: 'open' }] },
    });

    const calendars = await fetchHomeCalendars(['42']);
    expect(apiMock.get).toHaveBeenCalledWith('/v1/homes/calendars', { homeIds: '42' });
    expect(calendars['42']).toMatchObject({ calendar: expect.any(Array) });
  });

  it('maps list-shaped batch payloads onto requested home ids', async () => {
    apiMock.get.mockResolvedValueOnce({
      calendars: [
        { home_id: 7, days: [{ date: '2026-03-01', status: 'blocked' }] },
        { home_id: 8, days: [] },
      ],
    });

    const calendars = await fetchHomeCalendars(['7', '8']);
    expect(calendars['7']).toMatchObject({ home_id: 7 });
    expect(calendars['8']).toMatchObject({ home_id: 8 });
  });

  it('returns verbose calendars unchanged', () => {
    const payload = { '1': { days: [] } };
    expect(normalizeHomeCalendarsResponse(payload, true)).toEqual({ calendars: payload });
  });
});