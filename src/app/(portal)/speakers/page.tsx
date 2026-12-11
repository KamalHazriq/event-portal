import type { Metadata } from 'next';
import Link from 'next/link';

import { PageHero } from '@/components/PageHero';
import { cardClass } from '@/components/ui/classes';
import { getEventConfig } from '@/lib/config';
import { initials } from '@/lib/text';
import { formatShortDate, formatTimeRange } from '@/lib/time';
import { buildAgenda } from '@/modules/schedule/logic';
import {
  bioPreview,
  SHORT_BIO,
  speakerPhoto,
  speakersWithSessions,
} from '@/modules/schedule/speakers';

export const metadata: Metadata = { title: 'Speakers' };

/** Edits made on the secretariat pages show at once, so never frozen into the build. */
export const dynamic = 'force-dynamic';

/**
 * Who is speaking, with a photo (or their initials), title, a short bio and
 * the sessions they give. Every speaker has an anchor (#<id>), so a session
 * page can link straight to their card. Speakers on no session yet are left
 * out until they are put on one.
 */
export default function SpeakersPage() {
  const config = getEventConfig();
  const list = speakersWithSessions(buildAgenda(config));
  const timezone = config.event.timezone;

  return (
    <div className="space-y-4">
      <PageHero
        title="Speakers"
        icon="users"
        sub="Who is on stage, and when. Tap a session to open it."
      />

      {list.length === 0 ? (
        <p className={cardClass('text-ink-soft')}>
          The speakers will be listed here soon. The agenda has every session.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map(({ speaker, sessions }) => {
            const photo = speakerPhoto(speaker.photoPath);
            const longBio = speaker.bio.length > SHORT_BIO;
            return (
              <li
                key={speaker.id}
                id={speaker.id}
                className={cardClass(
                  'flex scroll-mt-24 flex-col gap-3 p-4 target:border-[#E2A93B]',
                )}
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
                    <span
                      aria-hidden="true"
                      className="grid size-16 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#F7D57A] to-[#E2A93B] text-lg font-bold text-[#0B1F45]"
                    >
                      {initials(speaker.name)}
                    </span>
                  )}
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold leading-snug text-ink">{speaker.name}</h2>
                    {speaker.title ? (
                      <p className="text-sm text-ink-soft">{speaker.title}</p>
                    ) : null}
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

                <div className="mt-auto border-t border-line pt-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                    {sessions.length === 1 ? 'Session' : 'Sessions'}
                  </h3>
                  <ul className="mt-1.5 space-y-1.5">
                    {sessions.map((session) => (
                      <li key={session.id}>
                        <Link
                          href={`/session/${session.id}`}
                          className="block rounded-md text-sm font-semibold text-ink no-underline hover:text-primary"
                        >
                          <span className="underline">{session.title}</span>
                          <span className="block font-normal text-ink-soft">
                            {formatShortDate(session.date, timezone)},{' '}
                            {formatTimeRange(session.start, session.end)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
