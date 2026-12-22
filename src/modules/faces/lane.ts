/**
 * One face reading at a time. Reading a face takes the server's only
 * processor for a second or so, so several at once would slow every page.
 * Selfies go ahead of wall photos: someone is waiting for them.
 * Pure, see lane.test.ts.
 */

/** Too many people are waiting already: ask them to try again shortly. */
export class LaneFull extends Error {}
/** The person left before their turn. */
export class LaneLeft extends Error {}

type Waiting = {
  start: () => void;
  leave: () => void;
  /** Told how many are ahead, each time that changes. */
  onPlace?: (ahead: number) => void;
};

export type LaneOptions = {
  /** A person is waiting: goes ahead of everything that is not urgent. */
  urgent?: boolean;
  onPlace?: (ahead: number) => void;
  /** Gives up the place when the person closes the page. */
  signal?: AbortSignal;
};

export function createLane({ maxWaiting = 12, restMs = 30 } = {}) {
  const urgent: Waiting[] = [];
  const later: Waiting[] = [];
  let busy = false;

  const tellPlaces = () => urgent.forEach((w, i) => w.onPlace?.(i + (busy ? 1 : 0)));

  function next(): void {
    if (busy) return;
    const turn = urgent.shift() ?? later.shift();
    if (!turn) return;
    busy = true;
    tellPlaces();
    turn.start();
  }

  function run<T>(job: () => Promise<T>, options: LaneOptions = {}): Promise<T> {
    const { onPlace, signal } = options;
    if (signal?.aborted) return Promise.reject(new LaneLeft());
    if (options.urgent && urgent.length >= maxWaiting) return Promise.reject(new LaneFull());
    return new Promise<T>((resolve, reject) => {
      const queue = options.urgent ? urgent : later;
      const onAbort = () => waiting.leave();
      const waiting: Waiting = {
        onPlace,
        leave: () => {
          const at = queue.indexOf(waiting);
          if (at < 0) return; // Already having its turn.
          queue.splice(at, 1);
          reject(new LaneLeft());
          tellPlaces();
        },
        start: () => {
          signal?.removeEventListener('abort', onAbort);
          job()
            .then(resolve, reject)
            .finally(() => {
              // A short rest, so pages waiting for the processor get a turn.
              setTimeout(() => {
                busy = false;
                next();
              }, restMs);
            });
        },
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      queue.push(waiting);
      if (busy) tellPlaces();
      else next();
    });
  }

  return { run };
}
