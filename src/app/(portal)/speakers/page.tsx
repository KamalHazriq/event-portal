import type { Metadata } from 'next';
import Link from 'next/link';

import { PageHero } from '@/components/PageHero';
import { cardClass } from '@/components/ui/classes';
import type { Speaker } from '@/lib/event-schema';
import { getEventConfig } from '@/lib/config';
import { initials } from '@/lib/text';
import { formatShortDate, formatTimeRange } from '@/lib/time';
import { buildAgenda, sessionTypeLabel } from '@/modules/schedule/logic';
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
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                    {sessionTypeLabel(session.type)}
                  </p>
                  <h3 className="text-lg font-bold leading-snug">
                    <Link
                      href={`/session/${session.id}`}
                      className="rounded-md text-ink no-underline hover:text-primary"
                    >
                      <span className="underline">{session.title}</span>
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
 * A dark figure in a suit, arms folded, lit from behind, with a question
 * mark over the face: a mystery speaker. A thin gold rim traces the
 * outline, and faint lines hint at the lapels, tie and folded arms.
 */
function MysterySilhouette() {
  return (
    <svg viewBox="0 0 100 125" aria-hidden="true" className="portrait-cutout">
      <defs>
        <radialGradient id="mystery-halo">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="46" r="32" fill="url(#mystery-halo)" />
      <g fill="#050c1c" style={{ filter: 'drop-shadow(0 0 1.2px #E2A93B)' }}>
        <path d="M34.5 31c0-13 8-20 16-20 10 0 16 7 15.5 19.5V37c0 11-7.5 19-16 19s-15.5-8-15.5-19Z" />
        <ellipse cx="34.5" cy="37" rx="2.6" ry="4.2" />
        <ellipse cx="66" cy="37" rx="2.6" ry="4.2" />
        <rect x="43" y="50" width="14" height="14" />
        <path d="M8 125V88c0-14 8-20 22-24l12-4h16l12 4c14 4 22 10 22 24v37Z" />
        <rect x="3" y="91" width="94" height="23" rx="11.5" />
      </g>
      <g fill="none" stroke="#E2A93B" strokeOpacity="0.35" strokeWidth="0.8">
        <path d="M37 63l9.5 23M63 63l-9.5 23" />
        <path d="M9 99c22-5 48-4 75 3M16 108c24-4 50-5 75-2" />
      </g>
      <path d="M47.5 62h5l1 16-3.5 5-3.5-5Z" fill="#E2A93B" fillOpacity="0.28" />
      <text
        x="50.5"
        y="45"
        textAnchor="middle"
        fontSize="30"
        fontWeight="800"
        fill="#F7D57A"
        fontFamily="inherit"
      >
        ?
      </text>
    </svg>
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
      <p className="relative z-10 -mt-4 w-[92%] rounded-xl border border-[#E2A93B]/60 bg-surface px-2 py-1.5 text-sm font-bold leading-snug text-ink shadow-md">
        {speaker.name}
      </p>
      {speaker.title ? (
        <p className="mt-1.5 text-xs leading-snug text-ink-soft">{speaker.title}</p>
      ) : null}
      {speaker.organisation ? (
        <p className="text-xs leading-snug text-ink-soft">{speaker.organisation}</p>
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
