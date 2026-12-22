import { CharHint } from '@/components/CharHint';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';

import { InstallApp } from '@/components/InstallApp';
import { getData } from '@/data';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { DEVICE_COOKIE, readDeviceId } from '@/lib/device';
import {
  clearAnnouncement,
  postAnnouncement,
  removeAlertDevices,
  sendTestAlert,
  sendTestToTeam,
  setTeamAuto,
  setFeedbackNudges,
  setTalkSoon,
  skipTalkSoon,
} from '@/modules/announce/actions';
import {
  TALK_SOON_KEYS,
  TALK_SOON_MINUTES,
  talkSoonOn,
  talksOfDay,
} from '@/modules/announce/talk-soon';
import {
  formatClock,
  fromMinutes,
  localDateTimeToInstant,
  resolveEventNow,
  toMinutes,
} from '@/lib/time';
import {
  ANNOUNCE_KEYS,
  ANNOUNCE_MAX_CHARS,
  ANNOUNCE_SOFT_CHARS,
  isLive,
  NUDGE_KEYS,
  NUDGE_WINDOW_MINUTES,
  parseAnnouncement,
  parseHistory,
} from '@/modules/announce/logic';
import { AlertsOptIn } from '@/modules/announce/components/AlertsOptIn';
import { TEAM_AUTO_KEY, teamAutoOn } from '@/modules/announce/team';
import { EVENT_FORM_SLUG } from '@/modules/feedback/logic';
import { deleteReminder } from '@/modules/reminders/actions';
import {
  parseReminders,
  REMINDERS_KEY,
  REMINDERS_PING_KEY,
  reminderStatus,
  sortReminders,
} from '@/modules/reminders/logic';
import { localClock, localDateTime } from '@/modules/reports/logic';
import { ALERT_LOG_KEY, parseAlertLog } from '@/modules/announce/alert-log';
import { WhenPicker } from '@/modules/announce/components/WhenPicker';
import { SuggestedMessages } from '@/modules/announce/components/SuggestedMessages';
import { suggestedMessages, suggestionDay } from '@/modules/announce/suggestions';
import { EARLY_KEY, parseEarlyCutoffs } from '@/modules/points/logic';
import { DEFAULT_DURATION, DURATION_CHOICES } from '@/modules/announce/logic';
import { FormPending } from '@/components/FormPending';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Announcements' };

const EXAMPLES = [
  'Buses to the venue leave the hotel lobby at 7:30 am.',
  'The next session starts in 10 minutes in the Grand Ballroom.',
  'Lunch is served at the Ballroom Foyer.',
  'Lucky draw in 5 minutes. Be in the hall to win.',
  'Tell us how it went: the summit feedback form is open.',
];

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const TEST_RESULT: Record<string, { text: string; good: boolean }> = {
  sent: { text: 'Test sent. It should arrive on this device within a few seconds.', good: true },
  failed: {
    text: 'The push service did not take the test. Try again in a minute.',
    good: false,
  },
  none: {
    text: 'This device has not turned on alerts yet. Open the portal home on this device, tap Turn on alerts, then try again.',
    good: false,
  },
};

export default async function AnnouncementsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const testKey = typeof params.test === 'string' ? params.test : '';
  const teamSent = /^team-sent-(\d+)$/.exec(testKey);
  const test = teamSent
    ? {
        text: `Test sent to ${teamSent[1]} team ${teamSent[1] === '1' ? 'phone' : 'phones'}. It should arrive within a few seconds.`,
        good: true,
      }
    : testKey === 'team-none'
      ? {
          text: 'No phone has team alerts on yet. On each secretariat phone, tap Turn on team alerts below.',
          good: false,
        }
      : TEST_RESULT[testKey];
  await requireAdmin('/admin/announce');
  const config = getEventConfig();
  const tz = config.event.timezone;
  const data = getData();
  const deviceId = readDeviceId((await cookies()).get(DEVICE_COOKIE)?.value);
  const [
    currentRaw,
    historyRaw,
    phones,
    nudgeSetting,
    teamAutoSetting,
    allSubs,
    remindersRaw,
    pingRaw,
    deviceLinks,
    people,
    alertLogRaw,
    earlyRaw,
    talkSoonRaw,
  ] = await Promise.all([
    data.settings.get(ANNOUNCE_KEYS.current),
    data.settings.get(ANNOUNCE_KEYS.history),
    data.push.count(),
    data.settings.get(NUDGE_KEYS.enabled),
    data.settings.get(TEAM_AUTO_KEY),
    data.push.list(),
    data.settings.get(REMINDERS_KEY),
    data.settings.get(REMINDERS_PING_KEY),
    data.players.links(),
    data.attendees.list(),
    data.settings.get(ALERT_LOG_KEY),
    data.settings.get(EARLY_KEY),
    data.settings.get(TALK_SOON_KEYS.enabled),
  ]);
  const alertLog = parseAlertLog(alertLogRaw);
  // Whose phone is whose: the name a phone signed in as on My points, if any.
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const ownerOf = new Map(deviceLinks.map((l) => [l.deviceId, nameOf.get(l.attendeeId) ?? '']));
  const teamAuto = teamAutoOn(teamAutoSetting);
  const nowDate = new Date();
  const toInstant = (local: string) => localDateTimeToInstant(local, tz);
  const reminders = sortReminders(parseReminders(remindersRaw)).map((r) => ({
    ...r,
    status: reminderStatus(r, nowDate, toInstant),
  }));
  const pingAge = pingRaw ? nowDate.getTime() - new Date(pingRaw).getTime() : null;
  const schedulerOn = pingAge !== null && pingAge < 3 * 60 * 1000;
  const teamPhones = allSubs.filter((p) => p.team).length;
  const mine = deviceId ? allSubs.filter((p) => p.deviceId === deviceId) : [];
  const thisPhoneAlerts = mine.length > 0;
  const thisPhoneTeam = mine.some((p) => p.team);
  const nudging = nudgeSetting === 'on';
  const current = parseAnnouncement(currentRaw);
  const live = isLive(current, new Date()) ? current : null;
  const history = parseHistory(historyRaw);

  const portalNow = resolveEventNow({ timezone: tz });
  const suggestions = suggestedMessages(
    config,
    portalNow,
    parseEarlyCutoffs(earlyRaw)[suggestionDay(config, portalNow.date).id] ?? null,
    nudging,
  );

  // The 10 minute talk reminders for today (or the first day, before the event).
  const talkSoon = talkSoonOn(talkSoonRaw);
  const talkDay = suggestionDay(config, portalNow.date);
  const talkList = await Promise.all(
    talksOfDay(talkDay.sessions, toMinutes).map(async ({ session, afterBreak }) => ({
      session,
      afterBreak,
      at: fromMinutes(toMinutes(session.start) - TALK_SOON_MINUTES),
      sent: await data.settings.get(TALK_SOON_KEYS.sentFor(session.id)),
    })),
  );

  const links = [
    { href: '', label: 'No link' },
    { href: '/', label: 'Home' },
    ...(config.features.schedule ? [{ href: '/agenda', label: 'Agenda' }] : []),
    ...(config.info ? [{ href: '/info', label: config.info.title }] : []),
    ...(config.features.photoWall ? [{ href: '/photos', label: 'Photos' }] : []),
    // The session summary posters.
    { href: '/recap', label: 'Recap (session posters)' },
    ...(config.features.resources ? [{ href: '/resources', label: 'Resources' }] : []),
    // Each talk with slides: its page, where "Open the slides" is.
    ...config.days.flatMap((d) =>
      d.sessions
        .filter((x) => !x.hidden && x.slidesUrl)
        .map((x) => ({ href: `/session/${x.id}`, label: `Slides: ${d.label}, ${x.title}` })),
    ),
    ...(config.features.leaderboard
      ? [
          { href: '/leaderboard', label: 'Leaderboard' },
          { href: '/me', label: 'My points' },
        ]
      : []),
    ...(config.features.polls ? [{ href: '/poll', label: 'Poll' }] : []),
    ...(config.features.feedback
      ? [{ href: `/feedback/${EVENT_FORM_SLUG}`, label: 'Feedback form for the whole summit' }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Announcements">
        A notification to the{' '}
        <strong className="text-ink">
          {phones} {phones === 1 ? 'phone' : 'phones'}
        </strong>{' '}
        with event alerts on. Tick the box to also show it as a banner on every attendee page.
      </AdminPageHeader>

      {live ? (
        <section
          aria-labelledby="now-showing"
          className="rounded-xl border-2 border-primary bg-surface p-4"
        >
          <h2 id="now-showing" className="text-sm font-semibold text-ink-soft">
            Showing now, since {localDateTime(live.at, tz).slice(11)}
            {live.pushed === null ? '' : `, sent to ${live.pushed} phones`}
          </h2>
          <p className="mt-1 text-lg font-bold text-ink">{live.text}</p>
          <form action={clearAnnouncement} className="mt-3">
            <button type="submit" className={buttonClass('secondary', 'md')}>
              Remove announcement
            </button>
          </form>
        </section>
      ) : null}

      {params.schedule === 'saved' ? (
        <p
          role="status"
          className="rounded-lg border border-success bg-success/10 p-3 font-semibold text-ink"
        >
          Scheduled. It goes out at the time you picked: see Scheduled below.
        </p>
      ) : params.schedule === 'nothing' ? (
        <p
          role="alert"
          className="rounded-lg border-2 border-warning bg-warning/10 p-3 font-semibold text-ink"
        >
          Nothing was sent: tick the notification, the banner, or both.
        </p>
      ) : params.schedule === 'bad' ? (
        <p
          role="alert"
          className="rounded-lg border-2 border-warning bg-warning/10 p-3 font-semibold text-ink"
        >
          Pick a date and time for Later.
        </p>
      ) : null}

      <form id="compose" action={postAnnouncement} className={cardClass('scroll-mt-24 space-y-4')}>
        <FormPending label="Posting" />
        <SuggestedMessages
          suggestions={suggestions}
          textId="announce-text"
          linkId="announce-link"
          pushId="announce-push"
        />
        <div>
          <label htmlFor="announce-text" className="block font-semibold text-ink">
            Message
          </label>
          <textarea
            id="announce-text"
            name="text"
            required
            maxLength={ANNOUNCE_MAX_CHARS}
            rows={3}
            placeholder={EXAMPLES[0]}
            className={fieldClass('mt-1 w-full py-2')}
          />
          <CharHint
            targetId="announce-text"
            soft={ANNOUNCE_SOFT_CHARS}
            warning="That is long: it may be cut short on phones' alerts and the big screen."
            note="Short works best on phone alerts."
          />
        </div>
        <fieldset>
          <legend className="font-semibold text-ink">Send it to</legend>
          <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1">
            <label className="flex min-h-11 items-center gap-2 text-ink">
              <input
                type="radio"
                name="audience"
                value="everyone"
                defaultChecked
                className="size-5"
              />
              Everyone
            </label>
            <label className="flex min-h-11 items-start gap-2 py-2 text-ink">
              <input type="radio" name="audience" value="team" className="mt-0.5 size-5 shrink-0" />
              <span>
                The secretariat team only
                <span className="block text-sm text-ink-soft">
                  A notification to the {teamPhones} team {teamPhones === 1 ? 'phone' : 'phones'}{' '}
                  with team alerts on. Attendees see nothing.
                </span>
              </span>
            </label>
          </div>
        </fieldset>
        <div>
          <label htmlFor="announce-link" className="block font-semibold text-ink">
            Tapping it opens
          </label>
          <select id="announce-link" name="href" className={fieldClass('mt-1 w-full')}>
            {links.map((l) => (
              <option key={l.href} value={l.href}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
        <WhenPicker timezone={tz} />
        <fieldset className="space-y-3">
          <legend className="font-semibold text-ink">How it goes out (for everyone)</legend>
          <label className="flex items-start gap-3 text-ink">
            <input
              id="announce-push"
              type="checkbox"
              name="push"
              defaultChecked
              className="mt-1 size-5"
            />
            <span>
              A notification to the {phones} {phones === 1 ? 'phone' : 'phones'} that turned on
              alerts
              <span className="block text-sm text-ink-soft">
                Use it for things people need to act on. Too many and they turn alerts off.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 text-ink">
            <input type="checkbox" name="banner" className="mt-1 size-5" />
            <span>
              Also a banner at the top of every attendee page
              <span className="block text-sm text-ink-soft">
                Off by default. It replaces the banner showing now.
              </span>
            </span>
          </label>
          <div className="pl-8">
            <div>
              <label htmlFor="announce-minutes" className="block font-semibold text-ink">
                If there is a banner: how long it stays up
              </label>
              <select
                id="announce-minutes"
                name="minutes"
                defaultValue={DEFAULT_DURATION}
                className={fieldClass('mt-1 w-full')}
              >
                {DURATION_CHOICES.map((c) => (
                  <option key={c.minutes} value={c.minutes}>
                    {c.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-sm text-ink-soft">
                Then it goes by itself. An hour suits most things; choose &ldquo;Until I take it
                down&rdquo; for something that must stay.
              </p>
            </div>
          </div>
        </fieldset>
        <button type="submit" className={buttonClass('primary', 'lg')}>
          Post or schedule
        </button>
      </form>

      <section aria-labelledby="reminders" className={cardClass('space-y-4')}>
        <div>
          <h2 id="reminders" className="text-lg font-bold text-ink">
            Scheduled
          </h2>
          <p className="text-ink-soft">
            Messages set to go out later: write one above and pick Later. Good for early setup calls
            like “Projector on, desks open” to the team.
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            {schedulerOn
              ? 'The scheduler is running, so reminders go out on the minute.'
              : 'The scheduler has not called in the last few minutes. Reminders still go out while a big screen page is open, otherwise set up the scheduler (see the deploy notes).'}
          </p>
        </div>
        {reminders.length === 0 ? (
          <p className="text-ink-soft">Nothing scheduled.</p>
        ) : (
          <ul className="divide-y divide-line">
            {reminders.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
                <span className="font-mono text-sm text-ink-soft">{r.at.replace('T', ' ')}</span>
                <span className="min-w-0 flex-1 text-ink">{r.text}</span>
                <span className="text-sm text-ink-soft">
                  {r.audience === 'team'
                    ? 'Team notification'
                    : [
                        (r.push ?? true) ? 'Notification' : null,
                        (r.banner ?? true) ? 'Banner' : null,
                      ]
                        .filter(Boolean)
                        .join(' + ')}{' '}
                  · {r.status === 'sent' ? 'Sent' : r.status === 'missed' ? 'Missed' : 'Waiting'}
                </span>
                <form action={deleteReminder}>
                  <input type="hidden" name="id" value={r.id} />
                  <button
                    type="submit"
                    className="min-h-11 px-2 text-sm font-semibold text-primary underline"
                  >
                    Remove
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="test-alerts" className={cardClass('space-y-4')}>
        <div>
          <h2 id="test-alerts" className="text-lg font-bold text-ink">
            Test your alerts
          </h2>
          <p className="mt-1 text-ink-soft">
            This device right now:{' '}
            <strong className={thisPhoneAlerts ? 'text-success' : 'text-warning'}>
              event alerts {thisPhoneAlerts ? 'on' : 'off'}
            </strong>
            ,{' '}
            <strong className={thisPhoneTeam ? 'text-success' : 'text-warning'}>
              team alerts {thisPhoneTeam ? 'on' : 'off'}
            </strong>
            .
          </p>
        </div>

        <details
          open={Boolean(test) || params.devices !== undefined}
          className="group rounded-lg border border-line p-3"
        >
          <summary className="cursor-pointer font-semibold text-ink">
            Test alerts, see who has them, set up this device
          </summary>
          <div className="mt-3 space-y-4">
            <ol className="list-decimal space-y-1 pl-5 text-ink">
              <li>
                On this device, tap <strong>Turn on team alerts</strong> below and allow it.
                (iPhone: add the app to the home screen first, then open it from the icon.)
              </li>
              <li>
                Tap <strong>Send a test to the team</strong>. A notification should arrive within a
                few seconds, and tapping it opens this console.
              </li>
              <li>
                To test what attendees get, open the portal in a <strong>private tab</strong>, tap{' '}
                <strong>Turn on alerts</strong> there, then post an announcement here.
              </li>
            </ol>

            <details className="rounded-lg border border-line p-3">
              <summary className="cursor-pointer font-semibold text-ink">
                Alert log: what was sent, and to whom ({alertLog.length})
              </summary>
              {alertLog.length === 0 ? (
                <p className="mt-2 text-sm text-ink-soft">Nothing sent yet.</p>
              ) : (
                <ul className="mt-2 divide-y divide-line">
                  {alertLog.map((e) => (
                    <li key={`${e.at}-${e.tag}`} className="py-2 text-sm">
                      <p className="font-semibold text-ink">
                        {localClock(e.at, tz)} · {e.title}
                        <span className="ml-2 font-normal text-ink-soft">
                          to {e.sent} {e.sent === 1 ? 'phone' : 'phones'}
                          {e.failed > 0 ? `, ${e.failed} failed` : ''}
                        </span>
                      </p>
                      <p className="text-ink-soft">{e.body}</p>
                      <p className="text-ink">
                        {e.names.length > 0 ? e.names.join(', ') : 'No names'}
                        {e.unnamed > 0
                          ? `${e.names.length > 0 ? ', plus ' : ' · '}${e.unnamed} not signed in on My points`
                          : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </details>

            <details
              id="devices"
              open={params.devices !== undefined}
              className="scroll-mt-24 rounded-lg border border-line p-3"
            >
              <summary className="cursor-pointer font-semibold text-ink">
                Devices with alerts on ({allSubs.length}: {teamPhones} team,{' '}
                {allSubs.length - teamPhones} attendee)
              </summary>
              {allSubs.length === 0 ? (
                <p className="mt-2 text-sm text-ink-soft">None yet.</p>
              ) : (
                <ul className="mt-2 divide-y divide-line text-sm">
                  {allSubs.map((sub) => (
                    <li
                      key={sub.endpoint}
                      className="flex flex-wrap items-center justify-between gap-x-4 py-1"
                    >
                      <span className="min-w-0 flex-1 basis-48 text-ink">
                        {ownerOf.get(sub.deviceId) ||
                          (sub.deviceId === deviceId
                            ? 'This device'
                            : 'Not signed in on My points')}
                      </span>
                      <span className="text-ink-soft">
                        {sub.team ? 'Secretariat team' : 'Attendee'} · since{' '}
                        {localDateTime(sub.createdAt, tz).replace('T', ' ')}
                      </span>
                      <form action={removeAlertDevices}>
                        <input type="hidden" name="scope" value="one" />
                        <input type="hidden" name="endpoint" value={sub.endpoint} />
                        <button
                          type="submit"
                          className="min-h-11 px-2 text-sm font-semibold text-primary underline"
                        >
                          Remove
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-ink-soft">
                A device shows a name once it has picked a name on My points. Signing people out
                does not turn their alerts off: alerts belong to the phone. Remove a device here and
                it stops getting alerts, and shows Turn on alerts again.
              </p>
              {params.devices === 'done' ? (
                <p role="status" className="mt-2 text-sm font-semibold text-success">
                  ✓ Done. Those devices get no more alerts.
                </p>
              ) : params.devices === 'confirm' ? (
                <p role="alert" className="mt-2 text-sm font-semibold text-ink">
                  Tick the box first.
                </p>
              ) : null}
              {allSubs.length > 0 ? (
                <form
                  action={removeAlertDevices}
                  className="mt-3 space-y-2 border-t border-line pt-3"
                >
                  <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
                    <input type="checkbox" name="confirm" value="yes" className="size-5" />
                    Yes, after testing: turn alerts off on these devices
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      name="scope"
                      value="attendees"
                      className={buttonClass('secondary', 'sm')}
                    >
                      Every attendee phone ({allSubs.length - teamPhones})
                    </button>
                    <button
                      type="submit"
                      name="scope"
                      value="all"
                      className={buttonClass('secondary', 'sm')}
                    >
                      Every device, team too ({allSubs.length})
                    </button>
                  </div>
                </form>
              ) : null}
            </details>

            <InstallApp laptopSteps />
            <AlertsOptIn team />

            <div className="flex flex-wrap gap-3">
              <form action={sendTestToTeam}>
                <FormPending label="Sending" />
                <button type="submit" className={buttonClass('primary', 'md')}>
                  Send a test to the team ({teamPhones})
                </button>
              </form>
              <form action={sendTestAlert}>
                <FormPending label="Sending" />
                <button type="submit" className={buttonClass('secondary', 'md')}>
                  Send a test to this device only
                </button>
              </form>
            </div>
            {test ? (
              <p
                role="status"
                className={`text-sm font-semibold ${test.good ? 'text-success' : 'text-warning'}`}
              >
                {test.text}
              </p>
            ) : null}
          </div>
        </details>
      </section>

      <section aria-labelledby="auto-heading" className="space-y-3">
        <h2 id="auto-heading" className="text-lg font-bold text-ink">
          Sent automatically
        </h2>
        <form
          action={setTeamAuto}
          className={cardClass('flex flex-wrap items-center justify-between gap-3')}
        >
          <input type="hidden" name="mode" value={teamAuto ? 'off' : 'on'} />
          <p className="min-w-0 flex-1 basis-60 text-ink">
            <span className="font-bold">
              Tell the team when something is waiting for approval: {teamAuto ? 'on' : 'off'}.
            </span>{' '}
            <span className="text-ink-soft">
              Team phones get one alert when a photo or comment waits, at most one every five
              minutes.
            </span>
          </p>
          <button type="submit" className={buttonClass('secondary', 'md')}>
            {teamAuto ? 'Turn off' : 'Turn on'}
          </button>
        </form>
        {config.features.feedback ? (
          <form
            id="nudges"
            action={setFeedbackNudges}
            className={cardClass('scroll-mt-24 flex flex-wrap items-center justify-between gap-3')}
          >
            <input type="hidden" name="mode" value={nudging ? 'off' : 'on'} />
            <p className="min-w-0 flex-1 basis-60 text-ink">
              <span className="font-bold">
                Automatic feedback reminders: {nudging ? 'on' : 'off'}.
              </span>{' '}
              <span className="text-ink-soft">
                Within {NUDGE_WINDOW_MINUTES} minutes after each talk with a feedback form, phones
                with alerts on get &quot;How was it? Rate it in under a minute&quot;. Sent while the
                big screen is open.
              </span>
            </p>
            <button type="submit" className={buttonClass('secondary', 'md')}>
              {nudging ? 'Turn off' : 'Turn on'}
            </button>
          </form>
        ) : null}

        <section
          id="talk-soon"
          aria-labelledby="talk-soon-heading"
          className={cardClass('scroll-mt-24 space-y-3')}
        >
          <form action={setTalkSoon} className="flex flex-wrap items-center justify-between gap-3">
            <input type="hidden" name="mode" value={talkSoon ? 'off' : 'on'} />
            <p className="min-w-0 flex-1 basis-60 text-ink">
              <span id="talk-soon-heading" className="font-bold">
                {TALK_SOON_MINUTES} minutes before each talk: {talkSoon ? 'on' : 'off'}.
              </span>{' '}
              <span className="text-ink-soft">
                A banner says &quot;Starting in {TALK_SOON_MINUTES} minutes&quot; so people head
                back in. After a break or a meal, phones with alerts on get it too; straight after
                another talk, only the banner changes. Breaks, meals and activities get none. It
                never covers a banner you posted. Follows &quot;running late&quot; on Live control.
              </span>
            </p>
            <button type="submit" className={buttonClass('secondary', 'md')}>
              {talkSoon ? 'Turn off' : 'Turn on'}
            </button>
          </form>
          {talkSoon && talkList.length > 0 ? (
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-ink">
                {talkDay.label}: {talkList.length} reminders, skip any you do not want
              </summary>
              <ul className="mt-1 divide-y divide-line rounded-lg border border-line">
                {talkList.map((t) => (
                  <li
                    key={t.session.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-2 text-sm"
                  >
                    <span className="min-w-0 flex-1 text-ink">
                      <span className="font-semibold tabular-nums">{formatClock(t.at)}</span>{' '}
                      {t.session.title}
                      <span className="text-ink-soft">
                        {' '}
                        · {t.afterBreak ? 'banner and alert' : 'banner only'}
                        {t.sent === 'skipped' ? ' · skipped' : t.sent ? ' · sent' : ''}
                      </span>
                    </span>
                    {t.sent && t.sent !== 'skipped' ? null : (
                      <form action={skipTalkSoon}>
                        <input type="hidden" name="sessionId" value={t.session.id} />
                        <input type="hidden" name="mode" value={t.sent ? 'undo' : 'skip'} />
                        <button
                          type="submit"
                          className={buttonClass('secondary', 'sm')}
                          aria-label={`${t.sent ? 'Send' : 'Skip'} the reminder for ${t.session.title}`}
                        >
                          {t.sent ? 'Send it' : 'Skip'}
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>
      </section>

      {history.length > 0 ? (
        <section aria-labelledby="history">
          <h2 id="history" className="font-bold text-ink">
            Sent before
          </h2>
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface">
            {history.map((a) => (
              <li key={a.id} className="p-3">
                <p className="text-ink">{a.text}</p>
                <p className="text-sm text-ink-soft">
                  {localDateTime(a.at, tz)}
                  {a.audience === 'team' ? ', team only' : ''}
                  {a.pushed === null ? ', page only' : `, sent to ${a.pushed} phones`}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
