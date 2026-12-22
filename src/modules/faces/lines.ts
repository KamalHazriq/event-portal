/**
 * Face search answers come as lines of JSON, one for each step, so the page
 * can move its bar. The last line has step "done". Pure, see lines.test.ts.
 */
export async function readLines<L extends { step?: string }>(
  response: Response,
  onLine: (line: L) => void,
): Promise<L> {
  if (!(response.headers.get('content-type') ?? '').includes('ndjson') || !response.body) {
    return (await response.json()) as L;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  for (;;) {
    const { done, value } = await reader.read();
    rest += decoder.decode(value, { stream: !done });
    const lines = rest.split('\n');
    rest = lines.pop() ?? '';
    for (const text of lines) {
      if (!text) continue;
      const line = JSON.parse(text) as L;
      if (line.step === 'done') return line;
      onLine(line);
    }
    if (done) throw new Error('the answer stopped early');
  }
}

/** "about 12 minutes left", from the pace so far. Empty until there is a pace. */
export function timeLeft(elapsedMs: number, done: number, left: number): string {
  if (done <= 0 || left <= 0) return '';
  const minutes = Math.round((elapsedMs / done / 60_000) * left);
  if (minutes < 1) return 'less than a minute left';
  return `about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} left`;
}
