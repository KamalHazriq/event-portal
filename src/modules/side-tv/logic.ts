/**
 * The side TV: a second screen beside the stage that shows its own views,
 * not the projector's. It either rotates through a list (mostly the photo
 * wall) or holds one view. Pure functions only; see logic.test.ts.
 *
 * The rotation is worked out from the clock, not stored, so every side TV
 * shows the same view at the same moment and a reload never restarts it.
 */
import type { ScreenView } from '@/modules/big-screen/logic';

export const SIDE_TV_KEYS = {
  mode: 'sidetv.mode',
  hold: 'sidetv.hold',
  loop: 'sidetv.loop',
} as const;

/** The views a side TV can show, in the order the admin page lists them. */
export const SIDE_TV_VIEWS = [
  'photos',
  'now-next',
  'qa',
  'comments',
  'poll',
  'leaderboard',
  'welcome',
  'arrivals',
  'countdown',
  'feedback',
] as const satisfies readonly ScreenView[];

export type SideTvView = (typeof SIDE_TV_VIEWS)[number];
export type SideTvMode = 'rotate' | 'hold';
export type LoopStep = { view: SideTvView; seconds: number };

export const MIN_SECONDS = 5;
export const MAX_SECONDS = 600;

/** Mostly the photo wall, with the agenda, questions and comments in between. */
export const DEFAULT_LOOP: LoopStep[] = [
  { view: 'photos', seconds: 60 },
  { view: 'now-next', seconds: 15 },
  { view: 'qa', seconds: 15 },
  { view: 'comments', seconds: 15 },
];

export function isSideTvView(value: unknown): value is SideTvView {
  return typeof value === 'string' && (SIDE_TV_VIEWS as readonly string[]).includes(value);
}

function clampSeconds(value: unknown): number | null {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, n));
}

/** The saved loop, or the default when nothing usable is saved. Unknown views are dropped. */
export function parseLoop(raw: string | null): LoopStep[] {
  if (!raw) return DEFAULT_LOOP;
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return DEFAULT_LOOP;
    const steps: LoopStep[] = [];
    for (const item of list) {
      const view = (item as { view?: unknown })?.view;
      const seconds = clampSeconds((item as { seconds?: unknown })?.seconds);
      if (isSideTvView(view) && seconds && !steps.some((s) => s.view === view)) {
        steps.push({ view, seconds });
      }
    }
    return steps.length > 0 ? steps : DEFAULT_LOOP;
  } catch {
    return DEFAULT_LOOP;
  }
}

export function parseMode(raw: string | null): SideTvMode {
  return raw === 'hold' ? 'hold' : 'rotate';
}

export function parseHold(raw: string | null): SideTvView {
  return isSideTvView(raw) ? raw : 'photos';
}

/** What the side TV shows at this moment. */
export function sideTvView(
  settings: { mode: SideTvMode; hold: SideTvView; loop: LoopStep[] },
  nowMs: number,
): SideTvView {
  if (settings.mode === 'hold' || settings.loop.length === 0) return settings.hold;
  const cycle = settings.loop.reduce((sum, s) => sum + s.seconds, 0);
  let at = Math.floor(nowMs / 1000) % cycle;
  for (const step of settings.loop) {
    if (at < step.seconds) return step.view;
    at -= step.seconds;
  }
  return settings.loop[0]!.view;
}
