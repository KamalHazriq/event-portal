import { describe, expect, it } from 'vitest';

import { parseManualPin, pinnedMinutes } from './schedule-delay-state';

const pin = { sessionId: 'talk', date: '2026-12-14', start: 660, end: 690, at: 1_000_000 };

describe('manual mode', () => {
  it('runs on inside the session, then holds at its last minute', () => {
    expect(pinnedMinutes(pin, pin.at)).toBe(660);
    expect(pinnedMinutes(pin, pin.at + 10 * 60_000)).toBe(670);
    // The talk ran over: the agenda still says it is on.
    expect(pinnedMinutes(pin, pin.at + 90 * 60_000)).toBe(689);
  });

  it('reads back only a whole, sensible pin', () => {
    expect(parseManualPin(JSON.stringify(pin))).toEqual(pin);
    expect(parseManualPin(null)).toBeNull();
    expect(parseManualPin('not json')).toBeNull();
    expect(parseManualPin(JSON.stringify({ ...pin, end: 600 }))).toBeNull();
  });
});
