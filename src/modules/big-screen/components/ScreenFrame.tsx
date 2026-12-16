import { Icon } from '@/components/icons';
import { PodiumView } from './PodiumView';
import { NumbersView } from './NumbersView';
import { FeedbackQrView } from './ScreenViews';
import { LoopView } from './LoopView';
import { AutoRefresh } from '@/components/AutoRefresh';

import { SCREEN_POLL_MS, SCREEN_VIEW_INFO } from '../logic';
import type { ScreenPayload } from '../load';
import { ReactionOverlay } from './ReactionOverlay';
import { SoundUnlock } from '@/modules/lucky-draw/components/SoundUnlock';

import { ViewTransition } from './ViewTransition';
import { PhotoPreloader } from './PhotoPreloader';
import { ScreenWatcher } from './ScreenWatcher';
import {
  ArrivalsView,
  CommentsView,
  CountdownView,
  LeaderboardView,
  LuckyDrawView,
  NamePickerView,
  NowNextView,
  PhotosView,
  PollView,
  QuestionsView,
  WelcomeView,
} from './ScreenViews';

/**
 * The full screen shell: the chosen view, plus a quiet corner with the event
 * name and the clock. Re-reads the server every few seconds.
 */
export function ScreenFrame({
  payload,
  reactions = [],
  banner = null,
  calm = false,
  shortName,
  orgLogo = null,
  clock,
  testMode,
  preload = [],
  version = null,
}: {
  payload: ScreenPayload;
  /** Recent taps from phones, floating up over the view. */
  reactions?: { id: string; emoji: string }[];
  /** The secretariat's announcement, shown across the foot of every view. */
  banner?: string | null;
  /** No moving background and no hexagon wipe, for a weak projector laptop. */
  calm?: boolean;
  shortName: string;
  /** The organiser's logo (Digital & Information), top left on every view. */
  orgLogo?: { src: string; alt: string } | null;
  clock: string;
  testMode: boolean;
  /** Photos to load ahead in the background (the most liked, once the points are frozen). */
  preload?: string[];
  /** Fingerprint of Stage control's choices: a change redraws the screen at once. */
  version?: string | null;
}) {
  const watcher = version ? <ScreenWatcher version={version} /> : null;
  // Handed over to slides: nothing at all, so the deck on top has a clean black screen.
  if (payload.view === 'slides') {
    return (
      <main id="main" className="relative h-svh w-full bg-black">
        <AutoRefresh intervalMs={30_000} />
        {watcher}
        <span className="sr-only">Handed over to slides. The portal is waiting behind.</span>
      </main>
    );
  }

  return (
    <main
      id="main"
      className={`screen-glow ${calm ? 'screen-calm' : ''} relative flex h-svh w-full flex-col overflow-hidden px-[5vw] pt-[9vh] ${banner ? 'pb-[16vh]' : 'pb-[5vh]'}`}
    >
      <AutoRefresh intervalMs={payload.view === 'podium' ? 1_500 : SCREEN_POLL_MS} />
      <SoundUnlock />
      {watcher}
      {preload.length > 0 ? <PhotoPreloader ids={preload} /> : null}
      {/* Welcome has its own visible title; every other view gets one for screen readers. */}
      {payload.view !== 'welcome' ? (
        <h1 className="sr-only">Big screen: {SCREEN_VIEW_INFO[payload.view].title}</h1>
      ) : null}
      {/* The same calm navy backdrop behind every view. */}
      <div
        aria-hidden="true"
        className="screen-bg keep-motion pointer-events-none absolute inset-0"
      >
        <span className="screen-blob screen-blob-a" />
        <span className="screen-blob screen-blob-b" />
        <span className="screen-blob screen-blob-c" />
        <span className="screen-hex" />
        <span className="screen-sweep" />
        <span className="screen-corner screen-corner-tl" />
        <span className="screen-corner screen-corner-tr" />
        <span className="screen-corner screen-corner-bl" />
        <span className="screen-corner screen-corner-br" />
      </div>

      <div className="absolute inset-x-[5vw] top-[2.5vh] z-20 flex items-center justify-between text-[clamp(0.8rem,1.2vw,1.6rem)] text-ink-soft">
        <span className="flex items-center gap-[1vw]">
          {orgLogo ? (
            // On a white tile: the logo is blue, made for white.
            <span className="inline-flex rounded-[0.5vw] bg-white px-[0.7vw] py-[0.5vh]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={orgLogo.src}
                alt={orgLogo.alt}
                className="block h-[clamp(1.4rem,2.6vh,3rem)] w-auto"
              />
            </span>
          ) : null}
          <span className="font-semibold">{shortName}</span>
        </span>
        <span className="tabular-nums">
          {testMode ? 'Test time ' : ''}
          {clock}
        </span>
      </div>

      {/* A hexagon wipe covers the change when the MC picks another view. */}
      <ViewTransition viewKey={payload.view} enabled={!calm}>
        <div key={payload.view} className="relative min-h-0 flex-1">
          {payload.view === 'welcome' ? <WelcomeView {...payload.props} /> : null}
          {payload.view === 'now-next' ? <NowNextView {...payload.props} /> : null}
          {payload.view === 'arrivals' ? <ArrivalsView {...payload.props} /> : null}
          {payload.view === 'countdown' ? <CountdownView {...payload.props} /> : null}
          {payload.view === 'lucky-draw' ? <LuckyDrawView {...payload.props} /> : null}
          {payload.view === 'name-picker' ? <NamePickerView {...payload.props} /> : null}
          {payload.view === 'photos' ? <PhotosView {...payload.props} /> : null}
          {payload.view === 'qa' ? <QuestionsView {...payload.props} /> : null}
          {payload.view === 'poll' ? <PollView {...payload.props} /> : null}
          {payload.view === 'leaderboard' ? <LeaderboardView {...payload.props} /> : null}
          {payload.view === 'comments' ? <CommentsView {...payload.props} /> : null}
          {payload.view === 'podium' ? <PodiumView {...payload.props} /> : null}
          {payload.view === 'numbers' ? <NumbersView {...payload.props} /> : null}
          {payload.view === 'feedback' ? <FeedbackQrView {...payload.props} /> : null}
          {payload.view === 'loop' ? <LoopView {...payload.props} calm={calm} /> : null}
        </div>
      </ViewTransition>
      {banner ? (
        // Keyed by the text, so a new announcement slides up again.
        <p
          key={banner}
          role="status"
          className="screen-banner absolute inset-x-[5vw] bottom-[3vh] z-30 rounded-[1vw] bg-primary px-[2.5vw] py-[2vh] text-[clamp(1.3rem,2.6vw,3.6rem)] font-bold leading-tight text-on-primary"
        >
          <span aria-hidden="true" className="mr-[1vw]">
            <Icon name="megaphone" className="inline size-[1em] align-middle" />
          </span>
          {banner}
        </p>
      ) : null}
      <ReactionOverlay reactions={reactions} />
    </main>
  );
}
