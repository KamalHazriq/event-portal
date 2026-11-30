import { describe, expect, it } from 'vitest';

import { countSharedFailure, isSharedRateLimited, sharedRateLimit } from './shared-rate-limit';

/** A settings store in memory, standing in for the database every copy shares. */
function fakeStore() {
  const rows = new Map<string, string>();
  return {
    rows,
    get: async (key: string) => rows.get(key) ?? null,
    set: async (key: string, value: string) => {
      rows.set(key, value);
      return { key, value, updatedAt: new Date().toISOString() };
    },
    remove: async (key: string) => rows.delete(key),
  };
}

const LIMIT = { limit: 3, windowMs: 60_000 };
let n = 0;
const fresh = () => `test:${Date.now()}:${n++}`;

describe('shared rate limits', () => {
  it('blocks once the failures counted by every copy reach the limit', async () => {
    const store = fakeStore();
    const key = fresh();
    const now = 1_000_000;
    // Simulate other copies: their counts are in the store, not in this memory.
    await store.set(`ratelimit:${key}`, JSON.stringify({ count: 3, resetAt: now + 60_000 }));
    const result = await isSharedRateLimited(key, LIMIT, now, store);
    expect(result.allowed).toBe(false);
    expect(result.retryAfter).toBe(60);
  });

  it('allows again after the window', async () => {
    const store = fakeStore();
    const key = fresh();
    const now = 2_000_000;
    await store.set(`ratelimit:${key}`, JSON.stringify({ count: 9, resetAt: now - 1 }));
    expect((await isSharedRateLimited(key, LIMIT, now, store)).allowed).toBe(true);
  });

  it('counts failures in the shared store', async () => {
    const store = fakeStore();
    const key = fresh();
    const now = 3_000_000;
    for (let i = 0; i < 3; i += 1) await countSharedFailure(key, LIMIT, now, store);
    expect(JSON.parse(store.rows.get(`ratelimit:${key}`) ?? '{}').count).toBe(3);
    expect((await isSharedRateLimited(key, LIMIT, now, store)).allowed).toBe(false);
  });

  it('refuses the attempt after the limit when every attempt counts', async () => {
    const store = fakeStore();
    const key = fresh();
    const now = 4_000_000;
    for (let i = 0; i < 3; i += 1) {
      expect((await sharedRateLimit(key, LIMIT, now, store)).allowed).toBe(true);
    }
    expect((await sharedRateLimit(key, LIMIT, now, store)).allowed).toBe(false);
  });

  it('falls back to the in-memory count when the database is out of reach', async () => {
    const broken = {
      get: async () => {
        throw new Error('down');
      },
      set: async () => {
        throw new Error('down');
      },
      remove: async () => false,
    };
    const key = fresh();
    const now = 5_000_000;
    expect((await isSharedRateLimited(key, LIMIT, now, broken)).allowed).toBe(true);
    for (let i = 0; i < 3; i += 1) await countSharedFailure(key, LIMIT, now, broken);
    expect((await isSharedRateLimited(key, LIMIT, now, broken)).allowed).toBe(false);
  });
});
