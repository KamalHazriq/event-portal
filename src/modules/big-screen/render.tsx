/**
 * Everything a /screen page does, in one place, so /screen and
 * /screen/<view> cannot drift apart.
 */
import { getData } from '@/data';
import { sideTvView } from '@/modules/side-tv/logic';
import { readSideTvSettings } from '@/modules/side-tv/server';
import { pageNowParam } from '@/lib/test-clock-server';
import { notFound } from 'next/navigation';
import { after } from 'next/server';

import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { resolveEventNow } from '@/lib/time';
import { runFeedbackNudges, runTalkSoon } from '@/modules/announce/nudges';
import { dispatchDueReminders } from '@/modules/reminders/dispatch';
import { readNowParam } from '@/modules/schedule/logic';

import { ScreenFrame } from './components/ScreenFrame';
import {
  loadScreenReactions,
  loadScreenView,
  NUMBERS_FROZEN_KEY,
  readScreenSettings,
  warmEventNumbers,
} from './load';
import { clockFromMinutes, type ScreenView } from './logic';
import { dispatchDuePolls } from '@/modules/backup/poll-schedule-server';
import { readPreload } from '@/modules/photos/top-server';
import { screenStateVersion } from './state';

export async function renderScreen(options: {
  /** A fixed view, or null to follow whatever the MC picked. */
  view: ScreenView | null;
  /** The side TV: its own rotation or held view, not the projector's. */
  side?: boolean;
  returnTo: string;
  nowParam: string | string[] | undefined;
}) {
  // The projector laptop signs in once like any other desk, for example as
  // "screen". The arrivals view shows names, so this is not public.
  await requireAdmin(options.returnTo);

  const config = getEventConfig();

  // Switched off in config means the pages do not exist, as for every module.
  if (!config.features.bigScreen) notFound();

  const now = resolveEventNow({
    timezone: config.event.timezone,
    overrideParam: await pageNowParam(readNowParam(options.nowParam)),
  });
  // Automatic feedback reminders ride on the projector's regular refresh.
  after(() => runFeedbackNudges(now).catch(() => 0));
  after(() => runTalkSoon(now).catch(() => 0));
  // And the scheduled reminders, in case the scheduler is not set up.
  after(() => dispatchDueReminders().catch(() => 0));
  after(() => dispatchDuePolls().catch(() => 0));
  const settings = await readScreenSettings();
  // Keeps a recent count of the event numbers ready, so the switch to the
  // numbers screen is quick. Not needed once they are frozen, nor during the podium.
  if (!options.side && (options.view ?? settings.view) !== 'podium') {
    after(async () => {
      const frozen = await getData().settings.get(NUMBERS_FROZEN_KEY);
      if (!frozen) warmEventNumbers();
    });
  }
  // The side TV works out its view from its own settings and the clock; each
  // regular refresh (every few seconds) moves it on when its turn is up.
  const sideView = options.side ? sideTvView(await readSideTvSettings(), Date.now()) : null;
  // Announcements stay on phones: the projector is left as a calm screen.
  const [payload, reactions, preload, version] = await Promise.all([
    loadScreenView(sideView ?? options.view ?? settings.view, now, settings),
    loadScreenReactions(),
    // The projector loads the most liked photos ahead, once the likes are frozen.
    // Paused while the podium is on: its drum rolls and reveals come first on
    // the venue Wi-Fi. The loading carries on once the podium is done.
    options.side || !config.features.photoWall || (options.view ?? settings.view) === 'podium'
      ? Promise.resolve([])
      : readPreload().catch(() => []),
    // The side TV follows its own rotation, not Stage control.
    options.side ? Promise.resolve(null) : screenStateVersion().catch(() => null),
  ]);

  return (
    <ScreenFrame
      payload={payload}
      reactions={reactions}
      calm={settings.calm}
      shortName={config.event.shortName}
      orgLogo={
        config.branding.organisationLogoPath
          ? {
              src: config.branding.organisationLogoPath,
              alt: config.branding.organisationName || 'Organiser logo',
            }
          : null
      }
      clock={clockFromMinutes(now.minutes)}
      testMode={now.isOverride}
      preload={preload}
      version={version}
    />
  );
}
