import { describe, expect, it } from 'vitest';

import { saveWay } from './save-file';

describe('saveWay', () => {
  it('picks the way that works on each device', () => {
    expect(saveWay('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', 5)).toBe('share');
    expect(saveWay('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('share');
    expect(saveWay('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe('zip');
    expect(saveWay('Mozilla/5.0 (Linux; Android 16; SM-S931B)', 5)).toBe('files');
    // A Windows laptop with a touch screen is still a laptop.
    expect(saveWay('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10)).toBe('zip');
  });
});
