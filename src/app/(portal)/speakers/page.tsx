import type { Metadata } from 'next';
import Link from 'next/link';

import { PageHero } from '@/components/PageHero';
import { cardClass } from '@/components/ui/classes';
import type { Speaker } from '@/lib/event-schema';
import { getEventConfig } from '@/lib/config';
import { initials } from '@/lib/text';
import { formatShortDate, formatTimeRange } from '@/lib/time';
import { buildAgenda } from '@/modules/schedule/logic';
import {
  bioPreview,
  SHORT_BIO,
  speakerPhoto,
  speakersBySession,
} from '@/modules/schedule/speakers';

export const metadata: Metadata = { title: 'Speakers' };

/** Edits made on the secretariat pages show at once, so never frozen into the build. */
export const dynamic = 'force-dynamic';

const GOLD_DISC =
  'grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#F7D57A] to-[#E2A93B] font-bold text-[#0B1F45]';

/**
 * Who is speaking, grouped under each session in agenda order. A speaker's
 * full card (photo or initials, title, bio) shows on the first session they
 * give, with an anchor (#<id>) so a session page can link to it; later
 * sessions show a short line pointing back. Sessions with no speaker are
 * left out.
 */
export default function SpeakersPage() {
  const config = getEventConfig();
  const days = speakersBySession(buildAgenda(config));
  const timezone = config.event.timezone;

  return (
    <div className="space-y-4">
      <PageHero
        title="Speakers"
        icon="users"
        sub="Who is on stage, session by session. Tap a session to open it."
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
                      <span className="underline">{session.title}</span>
                    </Link>
                  </h3>
                  <p className="text-sm text-ink-soft">
                    {formatTimeRange(session.start, session.end)}
                    {session.room ? ` · ${session.room}` : ''}
                  </p>
                </header>

                <ul className="grid gap-3 sm:grid-cols-2">
                  {speakers.map(({ speaker, first }) =>
                    first ? (
                      <SpeakerCard key={speaker.id} speaker={speaker} />
                    ) : (
                      <li
                        key={speaker.id}
                        className="flex items-center gap-3 rounded-xl border border-line p-3"
                      >
                        <span aria-hidden="true" className={`${GOLD_DISC} size-10 text-sm`}>
                          {speaker.mystery ? '?' : initials(speaker.name)}
                        </span>
                        <p className="min-w-0 text-sm">
                          <span className="font-semibold text-ink">{speaker.name}</span>{' '}
                          <a href={`#${speaker.id}`} className="text-primary underline">
                            See their card above
                          </a>
                        </p>
                      </li>
                    ),
                  )}
                </ul>
              </article>
            ))}
          </section>
        ))
      )}
    </div>
  );
}

function SpeakerCard({ speaker }: { speaker: Speaker }) {
  const photo = speakerPhoto(speaker.photoPath);
  const longBio = speaker.bio.length > SHORT_BIO;
  return (
    <li
      id={speaker.id}
      className="flex scroll-mt-24 flex-col gap-3 rounded-xl border border-line p-3 target:border-[#E2A93B]"
    >
      <div className="flex items-center gap-3">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- uploads are already shrunk to about 600 px
          <img
            src={photo}
            alt=""
            width={64}
            height={64}
            loading="lazy"
            decoding="async"
            className="size-16 shrink-0 rounded-full border-2 border-[#E2A93B] object-cover"
          />
        ) : (
          <span aria-hidden="true" className={`${GOLD_DISC} size-16 text-lg`}>
            {speaker.mystery ? <span className="text-3xl">?</span> : initials(speaker.name)}
          </span>
        )}
        <div className="min-w-0">
          <p className="text-base font-bold leading-snug text-ink">{speaker.name}</p>
          {speaker.title ? <p className="text-sm text-ink-soft">{speaker.title}</p> : null}
          {speaker.organisation ? (
            <p className="text-sm text-ink-soft">{speaker.organisation}</p>
          ) : null}
        </div>
      </div>

      {speaker.bio ? (
        longBio ? (
          <details className="group text-sm text-ink">
            <summary className="cursor-pointer list-none">
              <span className="group-open:hidden">{bioPreview(speaker.bio)} </span>
              <span className="font-semibold text-primary underline">
                <span className="group-open:hidden">Read more</span>
                <span className="hidden group-open:inline">Show less</span>
              </span>
            </summary>
            <p className="mt-2 whitespace-pre-line">{speaker.bio}</p>
          </details>
        ) : (
          <p className="whitespace-pre-line text-sm text-ink">{speaker.bio}</p>
        )
      ) : null}
    </li>
  );
}
