import { describe, expect, it } from 'vitest';
import {
  homeIdFromRecord,
  idString,
  isJsonRecord,
  nestedRecord,
  readNumber,
  readString,
} from './record-access';

describe('record-access', () => {
  it('reads primitives and nested records safely', () => {
    const record = { name: 'x', count: '3', nested: { id: 9 } };
    expect(isJsonRecord(record)).toBe(true);
    expect(isJsonRecord([])).toBe(false);
    expect(readString(record, 'name')).toBe('x');
    expect(readString(record, 'missing')).toBeNull();
    expect(readNumber(record, 'count')).toBe(3);
    expect(readNumber(record, 'name')).toBeNull();
    expect(nestedRecord(record, 'nested')).toEqual({ id: 9 });
    expect(idString(42)).toBe('42');
    expect(homeIdFromRecord({ homeId: 5 })).toBe('5');
    expect(homeIdFromRecord({ id: 9 })).toBe('9');
  });
});