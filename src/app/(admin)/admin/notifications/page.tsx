import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';

import { FormPending } from '@/components/FormPending';
import { buttonClass, cardClass } from '@/components/ui/classes';
import { getData } from '@/data';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { DEVICE_COOKIE, readDeviceId } from '@/lib/device';
import { formatClock, formatShortDate } from '@/lib/time';
import { AlertsOptIn } from '@/modules/announce/components/AlertsOptIn';
import { NUDGE_KEYS, NUDGE_WINDOW_MINUTES } from '@/modules/announce/logic';
import { sendTestNotification } from '@/modules/announce/test-actions';
import { EVENT_FORM_ID, EVENT_FORM_SLUG, isFormOpen, SETTING_KEYS } from '@/modules/feedback/logic';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Test notifications' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const RESULT: Record<string, { text: string; good: boolean }> = {
  sent: { text: 'Sent to this device. It should arrive within a few seconds.', good: true },
  failed: { text: 'The push service did not take it. Try again in a minute.', good: false },
  none: {
    text: 'This device does not have alerts on. Turn them on above, then try again.',
    good: false,
  },
  unknown: { text: 'That alert could not be found. Reload the page and try again.', good: false },
};

const OTHER_ALERTS = [
  {
    kind: 'poll',
    name: 'Poll open',
    when: 'When a poll opens, by hand or on its schedule.',
    opens: 'Poll',
  },
  {
    kind: 'announcement',
    name: 'Announcement',
    when: 'When you post on Announce with “Also send it as a notification” ticked.',
    opens: 'The link you pick (here: Home)',
  },
  {
    kind: 'lucky-draw',
    name: 'Lucky draw win',
    when: 'To the winner, when the draw picks them.',
    opens: 'Home',
  },
  {
    kind: 'team-message',
    name: 'Team message',
    when: 'An announcement sent to the secretariat team only.',
    opens: 'Admin home',
  },
  {
    kind: 'team-photo',
    name: 'Photo waiting (team)',
    when: 'To team phones when a photo needs approval.',
    opens: 'Photo approvals',
  },
  {
    kind: 'team-comment',
    name: 'Comment waiting (team)',
    when: 'To team phones when a comment or question needs a look.',
    opens: 'Comments',
  },
] as const;

function SendButton({
  kind,
  sessionId,
  label,
}: {
  kind: string;
  sessionId?: string;
  label: string;
}) {
  return (
    <form action={sendTestNotification}>
      <FormPending label="Sending" />
      <input type="hidden" name="kind" value={kind} />
      {sessionId ? <input type="hidden" name="sessionId" value={sessionId} /> : null}
      <button type="submit" className={buttonClass('secondary', 'sm')}>
        {label}
      </button>
    </form>
  );
}

export default async function TestNotificationsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requireAdmin('/admin/notifications');
  const params = await searchParams;
  const sentKind = typeof params.sent === 'string' ? params.sent : '';
  const sentSession = typeof params.session === 'string' ? params.session : '';
  const result = typeof params.result === 'string' ? RESULT[params.result] : undefined;

  const config = getEventConfig();
  const tz = config.event.timezone;
  const data = getData();
  const deviceId = readDeviceId((await cookies()).get(DEVICE_COOKIE)?.value);
  const [subs, settings] = await Promise.all([
    data.push.list(),
    data.settings.getAll().catch(() => []),
  ]);
  const values = new Map(settings.map((s) => [s.key, s.value]));
  const alertsOn = deviceId ? subs.some((s) => s.deviceId === deviceId) : false;
  const nudging = values.get(NUDGE_KEYS.enabled) === 'on';

  const days = config.days
    .map((day) => ({
      ...day,
      sessions: day.sessions.filter((s) => s.feedbackEnabled && !s.hidden),
    }))
    .filter((day) => day.sessions.length > 0);
  const eventFormOpen = isFormOpen(
    values.get(SETTING_KEYS.openFor(EVENT_FORM_ID)) ?? null,
    EVENT_FORM_ID,
  );

  // The result shows next to the button that was pressed.
  const resultFor = (kind: string, sessionId = '') =>
    result && sentKind === kind && sentSession === sessionId ? (
      <p
        role={result.good ? 'status' : 'alert'}
        className={`basis-full text-sm font-semibold ${result.good ? 'text-success' : 'text-ink'}`}
      >
        {result.good ? '✓ ' : ''}
        {result.text}
      </p>
    ) : null;

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Test notifications">
        Each button sends that alert to this device only, with the same words and link as the real
        one. The title starts with &ldquo;Test:&rdquo;. Tap the alert to check where it opens.
      </AdminPageHeader>

      <section aria-labelledby="this-device" className={cardClass('space-y-3')}>
        <h2 id="this-device" className="text-lg font-bold text-ink">
          This device
        </h2>
        {alertsOn ? (
          <p className="font-semibold text-success">✓ Alerts are on.</p>
        ) : (
          <>
            <p className="text-ink">
              Alerts are off. Turn them on to receive the tests. On an iPhone, add the portal to the
              Home Screen first.
            </p>
            <AlertsOptIn />
          </>
        )}
      </section>

      <section aria-labelledby="feedback" className={cardClass('space-y-4')}>
        <div>
          <h2 id="feedback" className="text-lg font-bold text-ink">
            Feedback reminders
          </h2>
          <p className="mt-1 text-ink-soft">
            {nudging
              ? `Automatic reminders are on: each goes to every phone with alerts on within ${NUDGE_WINDOW_MINUTES} minutes after its session ends, if the form is open.`
              : 'Automatic reminders are off, so none of these go out by themselves.'}{' '}
            <Link href="/admin/announce#nudges" className="font-semibold text-primary underline">
              Change on Announce
            </Link>
          </p>
        </div>

        {days.length === 0 ? (
          <p className="text-ink-soft">No session has a feedback form.</p>
        ) : (
          days.map((day) => (
            <div key={day.id}>
              <h3 className="font-semibold text-ink">
                {day.label}{' '}
                <span className="font-normal text-ink-soft">· {formatShortDate(day.date, tz)}</span>
              </h3>
              <ul className="mt-2 divide-y divide-line">
                {day.sessions.map((s) => {
                  const sent = values.has(NUDGE_KEYS.sentFor(s.id));
                  const open = isFormOpen(values.get(SETTING_KEYS.openFor(s.id)) ?? null, s.id);
                  return (
                    <li
                      key={s.id}
                      id={`fb-${s.id}`}
                      className="flex scroll-mt-24 flex-wrap items-center gap-x-4 gap-y-2 py-3"
                    >
                      <div className="min-w-0 flex-1 basis-60">
                        <p className="font-semibold break-words text-ink">{s.title}</p>
                        <p className="text-sm text-ink-soft">
                          Ends {formatClock(s.end)} · Opens{' '}
                          <Link href={`/feedback/${s.id}`} className="underline">
                            /feedback/{s.id}
                          </Link>{' '}
                          · {open ? 'Form open' : 'Form closed'} ·{' '}
                          {sent ? 'Reminder already sent' : 'Reminder not sent yet'}
                        </p>
                      </div>
                      <SendButton kind="feedback" sessionId={s.id} label="Send to this device" />
                      {resultFor('feedback', s.id)}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}

        {config.features.feedback ? (
          <div
            id="event-feedback"
            className="flex scroll-mt-24 flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4"
          >
            <div className="min-w-0 flex-1 basis-60">
              <p className="font-semibold text-ink">Whole summit feedback</p>
              <p className="text-sm text-ink-soft">
                Once, after the last session of the event · Opens{' '}
                <Link href={`/feedback/${EVENT_FORM_SLUG}`} className="underline">
                  /feedback/{EVENT_FORM_SLUG}
                </Link>{' '}
                · {eventFormOpen ? 'Form open' : 'Form closed'} ·{' '}
                {values.has(NUDGE_KEYS.eventSent) ? 'Already sent' : 'Not sent yet'}
              </p>
            </div>
            <SendButton kind="event-feedback" label="Send to this device" />
            {resultFor('event-feedback')}
          </div>
        ) : null}
      </section>

      <section aria-labelledby="other" className={cardClass('space-y-2')}>
        <h2 id="other" className="text-lg font-bold text-ink">
          Other alerts
        </h2>
        <ul className="divide-y divide-line">
          {OTHER_ALERTS.map((a) => (
            <li
              key={a.kind}
              id={a.kind}
              className="flex scroll-mt-24 flex-wrap items-center gap-x-4 gap-y-2 py-3"
            >
              <div className="min-w-0 flex-1 basis-60">
                <p className="font-semibold text-ink">{a.name}</p>
                <p className="text-sm text-ink-soft">
                  {a.when} Opens: {a.opens}.
                </p>
              </div>
              <SendButton kind={a.kind} label="Send to this device" />
              {resultFor(a.kind)}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
