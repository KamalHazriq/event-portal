import type { Metadata } from 'next';
import Link from 'next/link';

import { PageHero } from '@/components/PageHero';
import { cardClass } from '@/components/ui/classes';
import type { Speaker } from '@/lib/event-schema';
import { getEventConfig } from '@/lib/config';
import { initials } from '@/lib/text';
import { formatShortDate, formatTimeRange } from '@/lib/time';
import { pageNowParam } from '@/lib/test-clock-server';
import { resolveEventNow } from '@/lib/time';
import { buildAgenda, findNowAndNext, readNowParam } from '@/modules/schedule/logic';
import { SpeakerProfile } from '@/modules/schedule/components/SpeakerProfile';
import { speakerPhoto, speakersBySession } from '@/modules/schedule/speakers';

export const metadata: Metadata = { title: 'Speakers' };

/** Edits made on the secretariat pages show at once, so never frozen into the build. */
export const dynamic = 'force-dynamic';

/**
 * Who is speaking, grouped under each session in agenda order, as portrait
 * cards with a "View profile" pop-up for the bio. Sessions with no speaker
 * are left out.
 */
export default async function SpeakersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = getEventConfig();
  const agenda = buildAgenda(config);
  const timezone = config.event.timezone;
  const now = resolveEventNow({
    timezone,
    overrideParam: await pageNowParam(readNowParam((await searchParams).now)),
  });
  // Today's speakers first (or the next day's), then the days after, then
  // the days already over, so nobody scrolls past Day 1 to find Day 2.
  const all = speakersBySession(agenda);
  const focus = findNowAndNext(agenda, now).focusDay?.date ?? '';
  const days = [...all.filter((d) => d.date >= focus), ...all.filter((d) => d.date < focus)];

  return (
    <div className="space-y-4">
      <PageHero
        title="Speakers"
        icon="users"
        sub="Who is on stage today first, session by session. Tap a session to open it."
      />

      {days.length === 0 ? (
        <p className={cardClass('text-ink-soft')}>
          The speakers will be listed here soon. The agenda has every session.
        </p>
      ) : (
        days.map((day) => (
          <section key={day.dayId} aria-labelledby={`day-${day.dayId}`} className="space-y-3">
            <h2 id={`day-${day.dayId}`} className="pt-2 text-xl font-bold text-ink">
              {day.label}
              {day.date < focus ? <span className="font-normal text-ink-soft"> (done)</span> : null}
              <span className="font-normal text-ink-soft">
                {' '}
                · {formatShortDate(day.date, timezone)}
              </span>
            </h2>

            {day.groups.map(({ session, speakers }) => (
              <article key={session.id} className={cardClass('space-y-3 p-4')}>
                <header>
                  <h3 className="text-lg font-bold leading-snug">
                    <Link
                      href={`/session/${session.id}`}
                      className="rounded-md text-ink no-underline hover:text-primary"
                    >
                      {session.title}
                    </Link>
                  </h3>
                  <p className="text-sm text-ink-soft">
                    {/* Every talk is in the same hall, so no room here. */}
                    {formatTimeRange(session.start, session.end)}
                  </p>
                </header>

                <ul className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
                  {speakers.map(({ speaker, first }) => (
                    <SpeakerCard key={speaker.id} speaker={speaker} anchor={first} />
                  ))}
                </ul>
              </article>
            ))}
          </section>
        ))
      )}
    </div>
  );
}

/**
 * A mystery speaker: a dark figure in a suit, arms folded, lit from behind,
 * with a gold rim and a question mark over the face.
 */
function MysterySilhouette() {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small, fixed picture
    <img
      src="/speakers/mystery-silhouette.webp"
      alt=""
      loading="lazy"
      decoding="async"
      className="portrait-cutout"
    />
  );
}
/**
 * One speaker as a portrait card: the photo on a navy and gold tile, with
 * the name on a plate overlapping its foot. A photo with its background
 * removed rises above the tile. Only the first card for a speaker carries
 * the #<id> anchor that session pages link to.
 */
function SpeakerCard({ speaker, anchor }: { speaker: Speaker; anchor: boolean }) {
  const photo = speakerPhoto(speaker.photoPath);
  return (
    <li
      id={anchor ? speaker.id : undefined}
      className="portrait-card group flex scroll-mt-24 flex-col items-center text-center"
    >
      <div className="portrait w-full">
        <div className="portrait-tile group-target:shadow-[inset_0_0_0_3px_#E2A93B]" />
        <div className="portrait-clip">
          {speaker.mystery ? (
            <MysterySilhouette />
          ) : photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- uploads are already shrunk on upload
            <img
              src={photo}
              alt=""
              loading="lazy"
              decoding="async"
              className={speaker.photoCutout ? 'portrait-cutout' : 'portrait-photo'}
            />
          ) : (
            <span
              aria-hidden="true"
              className="absolute inset-0 grid place-items-center text-4xl font-bold text-[#F7D57A]"
            >
              {initials(speaker.name)}
            </span>
          )}
        </div>
      </div>
      {/* Every plate is the same height, so a row of cards lines up. */}
      <p className="relative z-10 -mt-4 flex min-h-[3.75rem] w-[92%] items-center justify-center rounded-xl border border-[#E2A93B]/60 bg-surface px-2 py-1.5 text-[0.8rem] font-bold leading-snug text-ink shadow-md">
        {speaker.name}
      </p>
      {speaker.title ? (
        <p className="mt-1.5 text-[0.7rem] leading-snug text-ink-soft">{speaker.title}</p>
      ) : null}
      {speaker.organisation ? (
        <p
          className={`${speaker.title ? '' : 'mt-1.5 '}text-[0.7rem] font-semibold leading-snug text-ink-soft`}
        >
          {speaker.organisation}
        </p>
      ) : null}
      {speaker.bio ? (
        <SpeakerProfile
          name={speaker.name}
          title={speaker.title}
          organisation={speaker.organisation}
          bio={speaker.bio}
          photo={speaker.photoCutout ? null : photo}
        />
      ) : null}
    </li>
  );
}
