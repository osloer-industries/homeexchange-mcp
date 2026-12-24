import { describe, expect, it } from 'vitest';
import { homeIdFromRecord, idString, readNumber, readString } from './record-access';

describe('record-access', () => {
  it('reads primitives and home ids from mixed shapes', () => {
    expect(readString({ name: 'x' }, 'name')).toBe('x');
    expect(readNumber({ count: '3' }, 'count')).toBe(3);
    expect(idString(12)).toBe('12');
    expect(homeIdFromRecord({ homeId: 5 })).toBe('5');
    expect(homeIdFromRecord({ id: 9 })).toBe('9');
  });
});