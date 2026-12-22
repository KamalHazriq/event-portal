import type { Metadata } from 'next';
import Link from 'next/link';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { eventIsOver } from '@/lib/event-over';

import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { displayUrl } from '@/lib/event-pass';
import { eventPass } from '@/lib/event-pass-server';
import { formatLongDate } from '@/lib/time';
import { SCREEN_VIEW_INFO } from '@/modules/big-screen/logic';
import { questionsChannel } from '@/modules/backup/server';
import { planDay } from '@/modules/runbook/logic';
import { testModeOn } from '@/modules/test-mode/server';
import { cardClass } from '@/components/ui/classes';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Event-day runbook' };

/** A section heading with a bar, so the page has clear landmarks. */
function Heading({ id, children, hint }: { id: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="mb-4 print:mb-2">
      <h2
        id={id}
        className="flex items-center gap-3 text-2xl font-bold text-ink print:break-after-avoid"
      >
        <span aria-hidden="true" className="h-6 w-1.5 rounded-full bg-primary print:bg-black" />
        {children}
      </h2>
      {hint ? <p className="mt-1 pl-[1.125rem] text-ink-soft">{hint}</p> : null}
    </div>
  );
}

/** A numbered step: a big number, a bold first line, and the detail under it. */
function Steps({ steps }: { steps: { title: React.ReactNode; body?: React.ReactNode }[] }) {
  return (
    <ol className="space-y-3">
      {steps.map((step, i) => (
        <li key={i} className={cardClass('flex gap-4 print:break-inside-avoid')}>
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-lg font-bold text-on-primary print:border print:border-black print:bg-white print:text-black"
          >
            {i + 1}
          </span>
          <div className="min-w-0 text-base leading-relaxed">
            <p className="font-bold text-ink">{step.title}</p>
            {step.body ? <p className="mt-0.5 text-ink-soft">{step.body}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** One role on the day: who, the pages they keep open, and what they do. */
type Role = {
  id: string;
  who: string;
  pages: { href: string; label: string }[];
  does: React.ReactNode[];
};

/**
 * One printable page for the secretariat: the key facts, the morning set up
 * for each device, a card for each role, a session by session plan for each
 * day worked out from the agenda, and what to do when something goes wrong.
 */
export default async function RunbookPage() {
  await requireAdmin('/admin/runbook');
  const config = getEventConfig();
  const { features } = config;
  const code = eventPass();
  const address = displayUrl(config.event.portalUrl);

  const surprise = config.surprise?.enabled ? config.surprise.targetAt : null;
  const lastDayId = config.days[config.days.length - 1]?.id;
  const questions = questionsChannel();
  const portalFirst = questions === 'portal';
  const testing = await testModeOn().catch(() => false);

  const morning = [
    {
      title: 'Projector laptop',
      body: (
        <>
          Open <code>{address}/screen</code> (or the installed Big screen app) and press F11 for
          full screen. Click the screen once so it may play sound (the podium drum roll). It follows
          what Stage control picks; while nothing is picked it plays the screensaver.
        </>
      ),
    },
    ...(features.checkIn
      ? [
          {
            title: 'Desk phones',
            body: (
              <>
                Sign in at <code>/admin</code> as <code>desk-1</code>, <code>desk-2</code> and so
                on, and open Desk. Try one business card scan and one name search. Keep Desk open
                all day: it keeps working if the Wi-Fi drops.
              </>
            ),
          },
          {
            title: 'Self check in tablet',
            body: (
              <>
                Sign in once, then open <code>{address}/kiosk?lock=1</code> on the stand. It stays
                on the kiosk until someone enters the PIN.
              </>
            ),
          },
        ]
      : []),
    {
      title: 'MC or floor manager phone',
      body: (
        <>
          Sign in as <code>mc</code> and open Stage control. A laptop with a presentation clicker
          works too: → or Page Down for the next cue.
        </>
      ),
    },
    {
      title: 'Secretariat lead',
      body: 'Sign in and keep Live control and Announce open. Check that the projector, a desk and the kiosk all answer.',
    },
    {
      title: 'Check the Wi-Fi and the mobile data',
      body: 'Open the portal on one phone on the hotel Wi-Fi and one on mobile data, and check the agenda loads.',
    },
  ];

  const roles: Role[] = [
    ...(features.checkIn
      ? [
          {
            id: 'desk',
            who: 'Registration desk',
            pages: [
              { href: '/admin/desk', label: 'Desk' },
              { href: '/admin/headcount', label: 'Headcount' },
            ],
            does: [
              'Scan the business card in the TNB app or the name tag. "Checked in" shows Early or Late.',
              'No card? Search by name or staff number, then Check in.',
              'Not on the list? Add them on the Desk page, then check them in.',
              ...(features.doorGift
                ? ['First check in opens the door gift spin: Spin, hand it over, Mark collected.']
                : []),
              'Checked in the wrong person? Undo it on Headcount.',
            ],
          },
          {
            id: 'kiosk',
            who: 'Self check in (kiosk)',
            pages: [{ href: '/kiosk?lock=1', label: 'Kiosk' }],
            does: [
              'Guests hold up their business card, or tap "No card? Type your name".',
              'Stay near it at busy times to help.',
              'Stuck or locked? Tap the Secretariat link at its foot and enter the PIN.',
            ],
          },
        ]
      : []),
    {
      id: 'stage',
      who: 'MC or floor manager',
      pages: [
        { href: '/admin/big-screen', label: 'Stage control' },
        { href: '/admin/live', label: 'Live control' },
      ],
      does: [
        'Stage control: Next and Previous move through the cues; the tiles pick any view. The settings for the view on screen sit under them.',
        'A talk runs over? Press Hold here on Live control: it stays on until you press Start next. Back to auto follows the printed times again.',
        ...(features.luckyDraw
          ? ['Lucky draw: Draw. Not in the room? Not here, then draw again. Nobody wins twice.']
          : []),
        'Name picker for a volunteer; the Podium view for the top three, with the drum roll.',
        'Between talks the screensaver plays riddles and facts: Reveal and Next on Stage control.',
      ],
    },
    {
      id: 'lead',
      who: 'Secretariat lead and moderator',
      pages: [
        { href: '/admin/announce', label: 'Announce' },
        ...(features.photoWall ? [{ href: '/admin/photos', label: 'Photos' }] : []),
        ...(features.comments ? [{ href: '/admin/comments', label: 'Comments' }] : []),
        ...(features.qa ? [{ href: '/admin/qa', label: 'Q&A' }] : []),
        ...(features.polls ? [{ href: '/admin/polls', label: 'Polls' }] : []),
        { href: '/admin/insights', label: 'Insights' },
      ],
      does: [
        'Announce: tap a suggested message or type one, then Post. It reaches every phone with alerts on.',
        `Every 15 minutes or so, approve what is waiting: ${[
          features.photoWall ? 'photos' : null,
          features.comments ? 'comments' : null,
          features.qa && portalFirst ? 'questions' : null,
        ]
          .filter(Boolean)
          .join(', ')}.`,
        ...(features.polls
          ? [
              portalFirst
                ? 'Polls: Open a poll and it goes on the projector and to every phone. Reveal shows the results.'
                : 'Polls run on Slido. The portal polls are the backup (see below).',
            ]
          : []),
        'Insights shows who has arrived and how the talks are rated.',
        'Never share the admin PIN outside the secretariat.',
      ],
    },
  ];

  const trouble = [
    {
      problem: 'The hotel Wi-Fi drops',
      fix: 'Phones carry on over mobile data; the portal is on the internet, not the hotel network. The projector keeps its last view: reconnect the laptop and it catches up within seconds.',
    },
    {
      problem: 'The Wi-Fi drops at the desk',
      fix: 'Keep scanning and checking in. An amber bar says how many check ins are saved on that device, and they go through by themselves when the connection is back (or press Send now). Do not reload the Desk page while offline. The big counter catches up afterwards.',
    },
    {
      problem: 'A business card will not scan',
      fix: 'Screen brightness up and closer to the camera; otherwise search by name or pick from the whole list on the Desk page. Nobody waits more than a few seconds.',
    },
    {
      problem: 'Someone is not on the list',
      fix: 'Add them on the Attendees page (or note them on paper), then check them in by name.',
    },
    {
      problem: 'Someone cannot open the portal',
      fix: 'They need the event code: scan a table tent or the welcome slide, or type the code above on the page that asks for it.',
    },
    ...(features.qa || features.polls
      ? [
          portalFirst
            ? {
                problem: 'Questions or polls are not working',
                fix: 'Q&A or Polls page: “The portal has trouble, switch to Slido”. Session pages then show the Slido button. Switch back the same way.',
              }
            : {
                problem: 'Slido is down',
                fix: 'Polls page: “Slido is down, switch to the portal”. Session pages then show the portal’s own Q&A and polls. Switch back the same way.',
              },
        ]
      : []),
    {
      problem: 'The portal is slow or will not load',
      fix: 'Check the dashboard Storage card. In the Firebase console, App Hosting shows whether the latest rollout is healthy; roll back to the previous one if a new one broke something.',
    },
    {
      problem: 'The big screen stutters',
      fix: 'Stage control, Effects: Calm mode turns off the moving background and the hexagon wipe. Close other programs on the laptop and keep it plugged in.',
    },
    {
      problem: 'Alerts are not arriving on a phone',
      fix: 'iPhone: the portal must be added to the Home Screen first, then opened from the icon. Android: allow notifications. On Announce, under Test your alerts, send a test to check.',
    },
    {
      problem: 'A phone was lost, or the PIN got out',
      fix: 'Admins page, Resets: Sign every desk out, then change the PIN (the portal-admin-pin secret) and roll out. Everyone signs in again with the new one.',
    },
    {
      problem: 'The self check in tablet is stuck or locked',
      fix: 'Open the Secretariat link at its foot (or /admin) and enter the PIN: that unlocks it. To use it again, open /kiosk?lock=1 from the Desk page.',
    },
    {
      problem: 'Something wrong is on the big screen',
      fix: 'Stage control: pick Welcome. To stop reactions floating up, Comments page: “Reactions on the big screen”. Hide a comment or photo from its page.',
    },
    {
      problem: 'A message for everyone, fast',
      fix: 'Announce page: type it and tick the notification box. It shows at the top of every phone and buzzes the phones with alerts on.',
    },
  ];

  return (
    <article className="text-ink">
      <div className="print:hidden">
        <AdminPageHeader title="Event-day runbook">
          {config.event.name}, {config.event.venue}. Print it with Ctrl and P, one copy per desk.
          The plan follows the agenda, so it stays right when the agenda changes.
        </AdminPageHeader>
      </div>
      {/* On paper: plain words, no blue band. */}
      <div className="hidden print:block">
        <p className="text-3xl font-bold">Event-day runbook</p>
        <p className="mt-2 text-lg">
          {config.event.name}, {config.event.venue}
        </p>
      </div>

      {testing && !eventIsOver() ? (
        <div
          role="note"
          className="mt-6 rounded-xl border-2 border-warning bg-surface p-4 print:hidden"
        >
          <p className="font-bold text-ink">Test mode is still on</p>
          <p className="mt-1 text-ink-soft">
            The day before Day 1, on the{' '}
            <Link href="/admin/admins" className="font-semibold text-primary">
              Admins
            </Link>{' '}
            page: clear everything except photos (delete rehearsal photos on Photos), sign every
            participant out, then turn test mode off.
          </p>
        </div>
      ) : null}

      {/* The three things people ask for most, big enough to read across a desk. */}
      <dl className="mt-6 grid gap-3 sm:grid-cols-3 print:break-inside-avoid">
        <div className={cardClass()}>
          <dt className="text-sm font-semibold text-ink-soft">Portal address</dt>
          <dd className="mt-1 break-all font-mono text-sm font-semibold">{address}</dd>
        </div>
        <div className={cardClass()}>
          <dt className="text-sm font-semibold text-ink-soft">Event code</dt>
          <dd className="mt-1 font-mono text-2xl font-bold tracking-widest">
            {code ?? <span className="text-base font-normal">not set on this copy</span>}
          </dd>
        </div>
        <div className={cardClass()}>
          <dt className="text-sm font-semibold text-ink-soft">Secretariat sign in</dt>
          <dd className="mt-1 font-semibold">
            <code>/admin</code> with the PIN
            <span className="block text-sm font-normal text-ink-soft">
              Signed in until the event ends. Never share the PIN.
            </span>
          </dd>
        </div>
      </dl>

      <nav aria-label="Jump to" className="mt-6 flex flex-wrap gap-2 print:hidden">
        {[
          ['#morning', 'Morning'],
          ['#roles', 'Who does what'],
          ...roles.map((r): [string, string] => [`#role-${r.id}`, r.who]),
          ...config.days.map((d): [string, string] => [`#plan-${d.id}`, d.label]),
          ['#trouble', 'If something goes wrong'],
          ['#after', 'After'],
        ].map(([href, label]) => (
          <a
            key={href}
            href={href}
            className="pressable rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink no-underline hover:border-primary"
          >
            {label}
          </a>
        ))}
      </nav>

      <section aria-labelledby="morning" className="mt-12 scroll-mt-24 print:mt-6">
        <Heading id="morning" hint="Before doors open, in this order.">
          Every morning
        </Heading>
        <Steps steps={morning} />
        <p className="mt-3 text-ink-soft">
          If a phone with the console is lost, change the admin PIN (the portal-admin-pin secret):
          every device is signed out at once.
        </p>
      </section>

      <section aria-labelledby="roles" className="mt-12 scroll-mt-24 print:mt-6">
        <Heading id="roles" hint="One card per job. Print the card for each person.">
          Who does what
        </Heading>
        <div className="grid gap-3 md:grid-cols-2">
          {roles.map((role) => (
            <section
              key={role.id}
              id={`role-${role.id}`}
              aria-labelledby={`role-${role.id}-h`}
              className={cardClass('scroll-mt-24 print:break-inside-avoid')}
            >
              <h3 id={`role-${role.id}-h`} className="text-xl font-bold">
                {role.who}
              </h3>
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                <span className="text-ink-soft">Keep open:</span>
                {role.pages.map((page) => (
                  <Link key={page.href} href={page.href} className="font-semibold text-primary">
                    {page.label}
                  </Link>
                ))}
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-soft">
                {role.does.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>

      {config.days.map((day) => {
        const plan = planDay(
          day.sessions
            .filter((s) => !s.hidden)
            .map((s) => ({
              id: s.id,
              title: s.title,
              type: s.type,
              start: s.start,
              end: s.end,
              qaEnabled: s.qaEnabled,
              feedbackEnabled: s.feedbackEnabled,
            })),
          features,
          {
            isLastDay: day.id === lastDayId,
            questions,
            surpriseAt:
              surprise && surprise.startsWith(day.date) ? surprise.slice(11, 16) : undefined,
          },
        );
        return (
          <section
            key={day.id}
            aria-labelledby={`plan-${day.id}`}
            className="mt-12 scroll-mt-24 print:mt-0 print:break-before-page"
          >
            <Heading
              id={`plan-${day.id}`}
              hint="What the projector shows, and what to do, for each session."
            >
              {day.label}, {formatLongDate(day.date, config.event.timezone)}
            </Heading>
            <ol className="space-y-2">
              {plan.map((step) => (
                <li
                  key={step.sessionId}
                  className={cardClass(
                    'grid gap-x-5 gap-y-2 sm:grid-cols-[9.5rem_1fr_auto] print:break-inside-avoid',
                  )}
                >
                  <span className="whitespace-nowrap font-mono text-base font-bold tabular-nums">
                    {step.time}
                  </span>
                  <div className="min-w-0">
                    <p className="text-lg font-semibold leading-snug">{step.title}</p>
                    {step.actions.length > 0 ? (
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-ink-soft">
                        {step.actions.map((action) => (
                          <li key={action}>{action}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                  <span
                    className={`h-fit w-fit rounded-full px-3 py-1 text-sm font-bold ${
                      step.view
                        ? 'bg-primary/15 text-ink print:border print:border-black'
                        : 'border border-line text-ink-soft'
                    }`}
                  >
                    {step.view
                      ? `Screen: ${SCREEN_VIEW_INFO[step.view].title}`
                      : "Speaker's slides"}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        );
      })}

      <section
        aria-labelledby="trouble"
        className="mt-12 scroll-mt-24 print:mt-0 print:break-before-page"
      >
        <Heading id="trouble" hint="The problem in bold, what to do under it.">
          If something goes wrong
        </Heading>
        <dl className="grid gap-3 md:grid-cols-2">
          {trouble.map((item) => (
            <div key={item.problem} className={cardClass('print:break-inside-avoid')}>
              <dt className="flex items-start gap-2 text-lg font-bold">
                <span aria-hidden="true" className="text-warning">
                  ⚠
                </span>
                {item.problem}
              </dt>
              <dd className="mt-1 text-ink-soft">{item.fix}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="after" className="mt-12 scroll-mt-24 print:mt-6">
        <Heading id="after">After the event</Heading>
        <Steps
          steps={[
            {
              title: 'Reports page',
              body: portalFirst
                ? 'Download the PDF summary and the Excel report. If Slido was used as the backup, upload its export into the report.'
                : 'Download the Excel report, and upload the Slido export into it.',
            },
            ...(features.photoWall
              ? [{ title: 'Photos page', body: 'Download the approved photos as a zip.' }]
              : []),
            {
              title: 'Pause the reminder job',
              body: 'Google Cloud Shell: gcloud scheduler jobs pause portal-reminders (see docs/CRON.md). Its schedule would start again next December.',
            },
            {
              title: 'Close the portal',
              body: 'Change the event code (the portal-event-pass secret) and the PIN so the portal closes to everyone.',
            },
            {
              title: 'Clean up',
              body: (
                <>
                  When the reports and photos are safe, delete the Neon project and the Firebase
                  backend.
                </>
              ),
            },
          ]}
        />
      </section>
    </article>
  );
}
