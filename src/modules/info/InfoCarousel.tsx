'use client';

import { useEffect, useRef, useState } from 'react';

import { Icon, type IconName } from '@/components/icons';

export type CarouselCard = {
  label: string;
  /** Where it is, then its hours: "Atrium M1, Level 12 · 7 am to 10:30 pm". */
  text: string;
  image?: string;
  /** Tapping the card opens this: the menu, or the hotel's page. */
  href?: string;
};

/** How long each card stays before the row moves on by itself. */
const STEP_MS = 3500;

/** Moves the row on by one card; at the end, back to the start. */
function stepRow(el: HTMLElement | null, dir: 1 | -1) {
  if (!el) return;
  const card = el.querySelector('li');
  const by = (card?.getBoundingClientRect().width ?? 240) + 12;
  const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
  if (dir === 1 && atEnd) el.scrollTo({ left: 0, behavior: 'smooth' });
  else el.scrollBy({ left: dir * by, behavior: 'smooth' });
}

/**
 * A row of cards that slides: on its own, a card every few seconds, until
 * someone touches it, hovers over it or tabs into it. Swipe on a phone, the
 * arrows on a laptop. Still for people who ask for less motion.
 */
export function InfoCarousel({
  heading,
  icon,
  tone,
  cards,
}: {
  heading: string;
  icon: IconName;
  tone: string;
  cards: CarouselCard[];
}) {
  const row = useRef<HTMLUListElement>(null);
  // Paused while someone is using the row; stays paused once they have swiped.
  const [held, setHeld] = useState(false);
  const [touched, setTouched] = useState(false);

  const step = (dir: 1 | -1) => stepRow(row.current, dir);

  useEffect(() => {
    if (held || touched || cards.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = row.current;
    if (!el) return;
    let timer = 0;
    // Only while the row is on screen.
    const seen = new IntersectionObserver(([entry]) => {
      window.clearInterval(timer);
      if (entry?.isIntersecting) timer = window.setInterval(() => stepRow(el, 1), STEP_MS);
    });
    seen.observe(el);
    return () => {
      seen.disconnect();
      window.clearInterval(timer);
    };
  }, [held, touched, cards.length]);

  return (
    <section aria-label={heading} className="mt-6 first:mt-0">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-semibold text-ink">
          <span
            aria-hidden="true"
            className={`badge-${tone} grid size-7 place-items-center rounded-full`}
          >
            <Icon name={icon} className="size-4" />
          </span>
          {heading}
        </h3>
        {/* Arrows on a laptop; a phone swipes. */}
        <span className="hidden gap-1.5 sm:flex">
          {([-1, 1] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              aria-label={dir === -1 ? `Previous in ${heading}` : `Next in ${heading}`}
              onClick={() => {
                setTouched(true);
                step(dir);
              }}
              className="pressable grid size-9 place-items-center rounded-full border border-line bg-surface text-ink hover:border-primary"
            >
              <Icon name="arrow" className={`size-4 ${dir === -1 ? 'rotate-180' : ''}`} />
            </button>
          ))}
        </span>
      </div>
      <ul
        ref={row}
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        onTouchStart={() => setTouched(true)}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
        className="-mx-6 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-6 px-6 pb-2 [scrollbar-width:none]"
      >
        {cards.map((c) => {
          const [where, ...rest] = c.text.split(' · ');
          const body = (
            <>
              {c.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={c.image}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-28 w-full object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={`badge-${tone} grid h-28 w-full place-items-center`}
                >
                  <Icon name={icon} className="size-8" />
                </span>
              )}
              <span className="flex grow flex-col gap-0.5 p-3">
                <span className="flex items-start justify-between gap-2 font-semibold leading-snug text-ink">
                  {c.label}
                  {c.href ? (
                    <Icon name="external" className="mt-0.5 size-3.5 shrink-0 text-ink-soft" />
                  ) : null}
                </span>
                <span className="text-sm text-ink-soft">{where}</span>
                {rest.length > 0 ? (
                  <span className="text-sm font-semibold text-ink">{rest.join(' · ')}</span>
                ) : null}
              </span>
            </>
          );
          const card = `info-tile tone-${tone} flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface no-underline`;
          return (
            <li key={c.label} className="w-60 shrink-0 snap-start sm:w-64">
              {c.href ? (
                <a href={c.href} target="_blank" rel="noopener noreferrer" className={card}>
                  {body}
                </a>
              ) : (
                <div className={card}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
