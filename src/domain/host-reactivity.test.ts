import { describe, expect, it } from 'vitest';
import { describeReactivityLevel } from './host-reactivity';

describe('describeReactivityLevel', () => {
  it('labels known codes and unknown values', () => {
    expect(describeReactivityLevel(3)).toEqual({ code: 3, label: 'high' });
    expect(describeReactivityLevel(99)).toEqual({ code: 99, label: 'unknown' });
    expect(describeReactivityLevel('high')).toEqual({ code: null, label: 'unknown' });
  });
});