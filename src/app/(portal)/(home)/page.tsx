import { pageNowParam } from '@/lib/test-clock-server';

import { getEventConfig } from '@/lib/config';
import { resolveEventNow } from '@/lib/time';
import { AutoRefresh } from '@/components/AutoRefresh';
import { pollsThisRequest, readBackupMode } from '@/modules/backup/server';
import { RuledHome } from '@/modules/look/RuledHome';
import { AnnouncementBanner } from '@/modules/announce/components/AnnouncementBanner';
import { DevTimeNotice } from '@/modules/schedule/components/DevTimeNotice';
import { EVENT_FORM_ID, EVENT_FORM_SLUG } from '@/modules/feedback/logic';
import { readFormSettings } from '@/modules/feedback/settings';
import { buildAgenda, findNowAndNext, nowLinkSuffix, readNowParam } from '@/modules/schedule/logic';

// What this page shows depends on the current time, so it is never cached.
export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Home, the same page in every style: the style only changes its finish (src/lib/look.ts). */
export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const config = getEventConfig();
  const params = await searchParams;

  const now = resolveEventNow({
    timezone: config.event.timezone,
    overrideParam: await pageNowParam(readNowParam(params.now)),
  });

  const nowAndNext = findNowAndNext(buildAgenda(config), now);
  const linkSuffix = nowLinkSuffix(now);

  // The whole-summit form is offered from the last day on, while it takes
  // answers. Before that, feedback is per session, on each session's page.
  const lastDay = config.days[config.days.length - 1]?.date ?? config.event.endDate;
  // The reads this page needs, side by side rather than one after another.
  const [eventFeedbackOpen, pollOpen] = await Promise.all([
    config.features.feedback && now.date >= lastDay
      ? readFormSettings(EVENT_FORM_ID).then((f) => f.open)
      : false,
    // Backup mode only: offer the open poll. Skipped entirely when polls are
    // off, so the static schedule preview never needs a database.
    config.features.polls
      ? readBackupMode().then(async (on) =>
          on ? (await pollsThisRequest()).some((poll) => poll.status === 'open') : false,
        )
      : false,
  ]);

  return (
    <>
      <AutoRefresh enabled={!now.isOverride} />
      <RuledHome
        banner={<AnnouncementBanner slim />}
        notice={<DevTimeNotice now={now} timezone={config.event.timezone} />}
        config={config}
        now={now}
        nowAndNext={nowAndNext}
        eventFeedbackOpen={eventFeedbackOpen}
        eventFeedbackHref={`/feedback/${EVENT_FORM_SLUG}${linkSuffix}`}
        pollOpen={pollOpen}
      />
    </>
  );
}
