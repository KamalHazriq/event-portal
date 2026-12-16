import type { Metadata } from 'next';
import Link from 'next/link';

import { postersOf } from '@/modules/recap/logic';
import { notFound } from 'next/navigation';

import { getEventConfig } from '@/lib/config';
import { isPlaceholderUrl, resourceHasSomethingReady } from '@/lib/placeholder';
import { buttonClass, cardClass } from '@/components/ui/classes';
import { PageHero } from '@/components/PageHero';

export const metadata: Metadata = { title: 'Resources' };

/**
 * Rendered on each request, not frozen into the build. The whole point of
 * this portal is that one build can serve another event by swapping
 * config/event.json, and a prerendered page would keep the old links.
 */
export const dynamic = 'force-dynamic';

/**
 * The take away page. Everything comes from the resources list in
 * config/event.json, so adding a link needs no code change.
 */
export default function ResourcesPage() {
  const config = getEventConfig();
  if (!config.features.resources) notFound();
  // Posters and slides put on a session, in agenda order.
  const fromSessions = config.days.flatMap((d) =>
    d.sessions.filter((x) => !x.hidden && (postersOf(x).length > 0 || x.slidesUrl)),
  );

  return (
    <div className="space-y-4">
      <PageHero title="Resources" icon="folder" sub="Slides and files from the summit." />

      {config.resources.length === 0 ? (
        <p className={cardClass('text-ink-soft')}>
          Nothing has been published yet. Check back after Day 3.
        </p>
      ) : (
        <ul className="space-y-2">
          {config.resources.map((resource) =>
            // Photos with no album link yet: the photo wall is the album.
            isPlaceholderUrl(resource.url) &&
            config.features.photoWall &&
            /photo/i.test(`${resource.id} ${resource.title}`) ? (
              <li key={resource.id}>
                <Link
                  href="/photos"
                  className="card-hover pressable block rounded-lg border border-line bg-surface p-4 no-underline hover:border-primary focus-visible:border-primary"
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-bold text-ink">{resource.title}</span>
                    <span className="shrink-0 text-xs font-semibold uppercase text-ink-soft">
                      Photo wall
                    </span>
                  </span>
                  <span className="mt-1 block text-sm text-ink-soft">
                    Everything shared and approved so far, on the Photos page.
                  </span>
                </Link>
              </li>
            ) : !resourceHasSomethingReady(resource) ? (
              // Not published yet: shown, so people know it is coming, but
              // not a link to a page that does not exist.
              <li key={resource.id} className={cardClass('block border-dashed')}>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-bold text-ink">{resource.title}</span>
                  <span className="shrink-0 text-xs font-semibold uppercase text-ink-soft">
                    Coming soon
                  </span>
                </span>
              </li>
            ) : (
              <li key={resource.id} className="rounded-lg border border-line bg-surface">
                {/* The title keeps at least 15rem: on a phone the button goes underneath. */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0 grow basis-60">
                    <p className="font-bold text-ink">{resource.title}</p>
                    {readyCount(resource) > 0 ? (
                      <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">
                        {readyCount(resource)} {readyCount(resource) === 1 ? 'file' : 'files'}
                      </p>
                    ) : null}
                  </div>
                  {isPlaceholderUrl(resource.url) ? null : (
                    <a
                      href={resource.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonClass('primary', 'md', 'shrink-0 gap-2')}
                    >
                      <span aria-hidden="true">⬇</span>
                      {resource.files.length > 0 || resource.kind === 'file'
                        ? 'Download all'
                        : 'Open'}
                      <span className="sr-only"> {resource.title} (opens in a new tab)</span>
                    </a>
                  )}
                </div>
                {readyCount(resource) > 0 ? (
                  <details className="border-t border-line">
                    <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-ink">
                      Pick one file ({readyCount(resource)})
                    </summary>
                    <ul className="divide-y divide-line px-4 pb-2">
                      {/* Only the files that can be opened: the rest are not out yet. */}
                      {resource.files
                        .filter((f) => !isPlaceholderUrl(f.url))
                        .map((f) => (
                          <li key={`${f.title}-${f.url}`}>
                            <a
                              href={f.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-between gap-3 py-2.5 text-ink no-underline hover:text-primary"
                            >
                              <span className="min-w-0">{f.title}</span>
                              <span aria-hidden="true" className="shrink-0 text-ink-soft">
                                ↗
                              </span>
                            </a>
                          </li>
                        ))}
                    </ul>
                  </details>
                ) : null}
              </li>
            ),
          )}
        </ul>
      )}

      {fromSessions.length > 0 ? (
        <section aria-labelledby="from-sessions" className="space-y-2 pt-2">
          <h2 id="from-sessions" className="text-lg font-bold text-ink">
            From the sessions
          </h2>
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {fromSessions.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-2 p-3">
                <Link
                  href={`/session/${x.id}`}
                  className="min-w-0 grow basis-48 font-semibold text-ink no-underline hover:text-primary"
                >
                  {x.title}
                </Link>
                {postersOf(x).map((poster, k, all) => (
                  <a
                    key={poster.url}
                    href={poster.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClass('secondary', 'sm')}
                  >
                    {poster.label || (all.length > 1 ? `Poster ${k + 1}` : 'Poster')}
                    <span className="sr-only"> for {x.title}</span>
                  </a>
                ))}
                {x.slidesUrl ? (
                  <a
                    href={x.slidesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClass('secondary', 'sm')}
                  >
                    {x.slidesLabel || 'Slides'}
                    <span className="sr-only"> for {x.title}</span>
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function readyCount(resource: { files: { url: string }[] }): number {
  return resource.files.filter((f) => !isPlaceholderUrl(f.url)).length;
}
