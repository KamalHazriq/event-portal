import { describe, expect, it } from 'vitest';

import { createLane, LaneFull, LaneLeft } from './lane';

/** A job that ends when told to. */
function job(log: string[], name: string) {
  let end = () => {};
  const ended = new Promise<void>((r) => (end = r));
  return {
    end,
    run: async () => {
      log.push(name);
      await ended;
      return name;
    },
  };
}
const settle = () => new Promise((r) => setTimeout(r, 5));

describe('the face reading queue', () => {
  it('runs one at a time, selfies before wall photos', async () => {
    const lane = createLane({ restMs: 0 });
    const log: string[] = [];
    const places: number[] = [];
    const [a, photo, selfie] = [job(log, 'a'), job(log, 'photo'), job(log, 'selfie')];
    const all = [
      lane.run(a.run),
      lane.run(photo.run),
      lane.run(selfie.run, { urgent: true, onPlace: (n) => places.push(n) }),
    ];
    await settle();
    expect(log).toEqual(['a']);
    expect(places).toEqual([1]);
    a.end();
    await settle();
    expect(log).toEqual(['a', 'selfie']);
    selfie.end();
    await settle();
    expect(log).toEqual(['a', 'selfie', 'photo']);
    photo.end();
    expect(await Promise.all(all)).toEqual(['a', 'photo', 'selfie']);
  });

  it('carries on after a job fails', async () => {
    const lane = createLane({ restMs: 0 });
    await expect(lane.run(() => Promise.reject(new Error('bad')))).rejects.toThrow('bad');
    expect(await lane.run(async () => 'ok')).toBe('ok');
  });

  it('turns people away when full, and lets a person leave', async () => {
    const lane = createLane({ maxWaiting: 1, restMs: 0 });
    const log: string[] = [];
    const first = job(log, 'first');
    const running = lane.run(first.run, { urgent: true });
    const left = new AbortController();
    const waiting = lane.run(async () => log.push('never'), { urgent: true, signal: left.signal });
    await expect(lane.run(async () => 1, { urgent: true })).rejects.toBeInstanceOf(LaneFull);
    left.abort();
    await expect(waiting).rejects.toBeInstanceOf(LaneLeft);
    first.end();
    await running;
    expect(await lane.run(async () => 2, { urgent: true })).toBe(2);
    expect(log).toEqual(['first']);
  });
});
