import { describe, expect, it } from 'vitest';

import { readLines, timeLeft } from './lines';

type Line = { step?: string; read?: number };
const answer = (chunks: string[]) =>
  new Response(
    new ReadableStream({
      start(c) {
        for (const x of chunks) c.enqueue(new TextEncoder().encode(x));
        c.close();
      },
    }),
    { headers: { 'Content-Type': 'application/x-ndjson' } },
  );

describe('readLines', () => {
  it('gives each step as it comes, also when a line is cut in two', async () => {
    const seen: Line[] = [];
    const last = await readLines<Line>(
      answer(['{"step":"photo","re', 'ad":1}\n{"step":"photo","read":2}\n', '{"step":"done"}\n']),
      (l) => seen.push(l),
    );
    expect(seen.map((l) => l.read)).toEqual([1, 2]);
    expect(last.step).toBe('done');
  });

  it('fails when the answer stops before the end', async () => {
    await expect(readLines(answer(['{"step":"photo"}\n']), () => undefined)).rejects.toThrow();
  });
});

describe('timeLeft', () => {
  it('goes by the pace so far', () => {
    expect(timeLeft(0, 0, 396)).toBe('');
    expect(timeLeft(20_000, 10, 360)).toBe('about 12 minutes left');
    expect(timeLeft(20_000, 10, 30)).toBe('about 1 minute left');
    expect(timeLeft(20_000, 10, 5)).toBe('less than a minute left');
  });
});
