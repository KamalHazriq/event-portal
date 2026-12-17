import type { CSSProperties } from 'react';
import Link from 'next/link';

import { eventNumbersSoon } from '@/modules/big-screen/load';
import type { NumbersTile } from '@/modules/big-screen/numbers';
import { RULED_CONTAINER } from '@/components/ruled/RuledChrome';
import { Icon } from '@/components/icons';

import { CountUp } from './CountUp';
import { homeHighlights, type HomeHighlights } from './home-highlights';

const fmt = (n: number) => n.toLocaleString('en-GB');

/** The two rows of tiles, four each so the grid has no gaps. */
const VOICE = ['feedback', 'comments', 'polls', 'commentLikes'];
const PHOTOS = ['photos', 'photoComments', 'photoLikes'];

/**
 * After the event, on Home: what everyone did together, in the blue band edge
 * to edge. A headline total, then two rows of four (your voice in green,
 * photos in teal with the points in gold), each with a readable bar per day,
 * then the highlights: the most liked photo and the most active guests.
 */
export async function HomeNumbers({
  eventName,
  bandStyle,
}: {
  eventName: string;
  bandStyle: CSSProperties;
}) {
  const [numbers, highlights] = await Promise.all([
    eventNumbersSoon().catch(() => null),
    homeHighlights().catch(() => null),
  ]);
  if (!numbers || numbers.total === 0) return null;
  const days = numbers.pulse.map((d) => d.label);
  const byKey = new Map(numbers.tiles.map((t) => [t.key, t]));
  const pick = (keys: string[]) =>
    keys.map((k) => byKey.get(k)).filter((t): t is NumbersTile => Boolean(t));
  const busiest = [...numbers.pulse].sort((a, b) => b.total - a.total)[0];

  return (
    <section
      aria-labelledby="home-numbers-h"
      data-reveal
      data-theme="dark"
      className="home-hud blue-band relative mt-8 ml-[calc(50%-50vw)] w-screen overflow-hidden py-8 text-ink sm:py-10 lg:mt-10"
      style={bandStyle}
    >
      <span aria-hidden="true" className="blue-band-glow" />
      <div className={`${RULED_CONTAINER} relative`}>
        <p className="hud-eyebrow text-xs">Thank you for taking part</p>
        <h2
          id="home-numbers-h"
          className="mt-1 font-display text-2xl font-medium leading-tight text-ink sm:text-3xl"
        >
          {eventName} in numbers
        </h2>

        <p className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-display text-6xl font-extrabold leading-none tabular-nums text-ink sm:text-7xl">
            <CountUp value={numbers.total} grouped />
          </span>
          <span className="text-base text-ink-soft">interactions</span>
        </p>
        {/* The story in one line: who, when, and how much each. */}
        <ul className="mt-3 flex flex-wrap gap-2 text-sm">
          {numbers.people > 0 ? (
            <li className="home-fact">
              <b>{fmt(numbers.people)}</b> people took part
            </li>
          ) : null}
          {busiest && busiest.total > 0 ? (
            <li className="home-fact">
              Busiest day: <b>{busiest.label}</b> ({fmt(busiest.total)})
            </li>
          ) : null}
          {numbers.points.perPerson > 0 ? (
            <li className="home-fact">
              About <b>{fmt(numbers.points.perPerson)}</b> points each
            </li>
          ) : null}
        </ul>

        <Row title="Your voice">
          {pick(VOICE).map((t) => (
            <Tile key={t.key} tile={t} tone="voice" days={days} />
          ))}
        </Row>

        <Row title="Photos">
          {pick(PHOTOS).map((t) => (
            <Tile key={t.key} tile={t} tone="photos" days={days} />
          ))}
          <li className="hud-panel tone-points flex min-w-0 flex-col p-4">
            <p className="hud-label flex items-center gap-2 text-xs leading-tight">
              <span aria-hidden="true" className="hud-dot shrink-0" />
              Points earned
            </p>
            <p className="mt-2 font-display text-3xl font-extrabold leading-none tabular-nums text-ink sm:text-4xl">
              <CountUp value={numbers.points.total} grouped />
            </p>
            <p className="mt-auto pt-4 text-sm text-ink-soft">
              {numbers.people > 0 ? (
                <>
                  by <b className="text-ink">{fmt(numbers.people)}</b> people
                </>
              ) : null}
            </p>
          </li>
        </Row>

        {highlights ? <Highlights highlights={highlights} /> : null}
      </div>
    </section>
  );
}

function Row({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-7">
      <h3 className="hud-label text-xs">{title}</h3>
      <ol className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</ol>
    </div>
  );
}

/** One count, with a bar per event day on one scale and the number beside it. */
function Tile({ tile, tone, days }: { tile: NumbersTile; tone: string; days: string[] }) {
  const max = Math.max(1, ...tile.byDay);
  return (
    <li className={`hud-panel tone-${tone} flex min-w-0 flex-col p-4`}>
      <p className="hud-label flex items-center gap-2 text-xs leading-tight">
        <span aria-hidden="true" className="hud-dot shrink-0" />
        <span className="min-w-0">{tile.label}</span>
      </p>
      <p className="mt-2 font-display text-3xl font-extrabold leading-none tabular-nums text-ink sm:text-4xl">
        <CountUp value={tile.value} grouped />
      </p>
      <ul className="mt-auto space-y-2 pt-4" aria-label={`${tile.label} by day`}>
        {tile.byDay.map((n, i) => {
          const day = days[i] ?? `Day ${i + 1}`;
          return (
            <li key={day} className="text-xs">
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-ink-soft">{day}</span>
                <span className="font-semibold tabular-nums text-ink">{fmt(n)}</span>
              </span>
              <span className="home-day-track mt-1" aria-hidden="true">
                <span className="home-day-bar" style={{ width: `${(n / max) * 100}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
    </li>
  );
}

function Highlights({ highlights }: { highlights: HomeHighlights }) {
  const { topPhoto, mostComments, mostPhotos } = highlights;
  if (!topPhoto && !mostComments && !mostPhotos) return null;
  return (
    <div className="mt-7">
      <h3 className="hud-label text-xs">Highlights</h3>
      <ul className="mt-2 grid gap-3 sm:grid-cols-2">
        {topPhoto ? (
          <li className="hud-panel tone-points min-w-0 p-3">
            <Link
              href="/photos?sort=liked#wall"
              className="flex items-center gap-3 text-ink no-underline"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/photos/${topPhoto.id}?size=thumb`}
                alt=""
                loading="lazy"
                className="aspect-[4/3] w-24 shrink-0 rounded-lg object-cover sm:w-36"
              />
              <span className="min-w-0">
                <span className="hud-label block text-xs">Most liked photo</span>
                <span className="mt-1 line-clamp-2 block font-semibold">
                  {topPhoto.caption || 'A photo from the wall'}
                </span>
                <span className="mt-1 flex items-center gap-1 text-sm text-ink-soft">
                  <Icon name="heart" filled className="size-4 text-rose-300" />
                  <b className="tabular-nums text-ink">{fmt(topPhoto.likes)}</b> likes
                  {topPhoto.by ? <span className="truncate">· {topPhoto.by}</span> : null}
                </span>
              </span>
            </Link>
          </li>
        ) : null}
        {mostComments || mostPhotos ? (
          <li className="hud-panel tone-points min-w-0 p-4">
            <span className="hud-label block text-xs">Most active</span>
            <dl className="mt-2 space-y-2 text-sm">
              {mostComments ? (
                <div>
                  <dt className="text-ink-soft">Most comments</dt>
                  <dd className="font-semibold text-ink">
                    {mostComments.name}{' '}
                    <span className="font-normal tabular-nums text-ink-soft">
                      ({fmt(mostComments.count)})
                    </span>
                  </dd>
                </div>
              ) : null}
              {mostPhotos ? (
                <div>
                  <dt className="text-ink-soft">Most photos shared</dt>
                  <dd className="font-semibold text-ink">
                    {mostPhotos.name}{' '}
                    <span className="font-normal tabular-nums text-ink-soft">
                      ({fmt(mostPhotos.count)})
                    </span>
                  </dd>
                </div>
              ) : null}
            </dl>
          </li>
        ) : null}
      </ul>
    </div>
  );
}
