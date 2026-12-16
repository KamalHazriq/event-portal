import type { Metadata } from 'next';
import Link from 'next/link';

import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { getData } from '@/data';
import { RevealButton } from '@/modules/big-screen/components/RevealButton';
import { FullScreenButton } from '@/modules/big-screen/components/FullScreenButton';
import { AutoRefresh } from '@/components/AutoRefresh';
import {
  clampPodiumStep,
  parsePodiumSize,
  podiumGroups,
  podiumNextStage,
  SCREEN_KEYS,
} from '@/modules/big-screen/logic';
import { loadScoreboard } from '@/modules/points/server';

export const dynamic = 'force-dynamic';

// Its own home screen app, so the saved icon opens the reveal, not the kiosk.
export const metadata: Metadata = {
  title: 'Reveal the champions',
  manifest: '/reveal/app.webmanifest',
};

/**
 * The VIP's button for the podium reveal, on an iPad signed in to the
 * secretariat. One glowing hexagon: hold it to reveal the next stage on the
 * projector. Its colour shows what comes next (places 4 and below, bronze,
 * silver, gold). No names here, so the iPad never gives the game away.
 * Stage control keeps its own buttons as a backup.
 */
export default async function RevealPage() {
  await requireAdmin('/reveal');
  const config = getEventConfig();
  const data = getData();
  const [view, sizeRaw, stepRaw, board] = await Promise.all([
    data.settings.get(SCREEN_KEYS.view),
    data.settings.get(SCREEN_KEYS.podiumSize),
    data.settings.get(SCREEN_KEYS.podiumStep),
    config.features.leaderboard ? loadScoreboard({ shared: true }) : null,
  ]);
  const size = parsePodiumSize(sizeRaw);
  const groups = board ? podiumGroups(board.people, size) : [];
  const step = clampPodiumStep(Number(stepRaw ?? 0), groups.length);
  const next = podiumNextStage(groups, step);
  // The first press puts the podium on the projector, before anything is revealed.
  const open = view !== 'podium' && next.kind !== 'done';
  const kind = open ? 'open' : next.kind === 'done' ? null : next.kind;

  return (
    <main
      id="main"
      className="relative flex min-h-svh flex-col items-center justify-center gap-8 overflow-hidden px-4 py-10 text-center"
    >
      <h1 className="sr-only">Reveal the champions</h1>
      <FullScreenButton />
      {/* With no button on screen (nothing to reveal yet, or all done), keep
          checking, so the iPad picks up a freeze or a "Start again" by itself.
          The button does its own checking while it is shown. */}
      {kind === null || groups.length === 0 ? <AutoRefresh intervalMs={4000} /> : null}
      {groups.length === 0 ? (
        <p className="text-xl text-ink-soft">
          Nobody has points yet, so there is nothing to reveal.
        </p>
      ) : kind === null ? (
        <div className="reveal-done">
          <p aria-hidden="true" className="text-[min(30vw,12rem)] leading-none">
            🎉
          </p>
          <p className="mt-4 text-4xl font-bold text-ink">Thank you!</p>
          <p className="mt-2 text-lg text-ink-soft">All the champions are on the big screen.</p>
        </div>
      ) : (
        <RevealButton kind={kind} label={open ? 'Open the podium' : next.label} step={step} />
      )}
      <Link
        href="/admin/big-screen"
        className="absolute right-4 bottom-4 text-xs text-ink-soft opacity-50 no-underline hover:opacity-100"
      >
        Stage control
      </Link>
    </main>
  );
}
