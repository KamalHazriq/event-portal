import type { CSSProperties } from 'react';

import { eventNumbersSoon } from '@/modules/big-screen/load';
import type { NumbersTile } from '@/modules/big-screen/numbers';
import { RULED_CONTAINER } from '@/components/ruled/RuledChrome';

import { CountUp } from './CountUp';

const fmt = (n: number) => n.toLocaleString('en-GB');

/**
 * After the event, on Home: what everyone did together, dressed like the
 * projector's "in numbers" screen (glowing panels, a dot and bars per day in
 * each family's colour), in the blue band edge to edge.
 */
export async function HomeNumbers({
  eventName,
  bandStyle,
}: {
  eventName: string;
  bandStyle: CSSProperties;
}) {
  const numbers = await eventNumbersSoon().catch(() => null);
  if (!numbers || numbers.total === 0) return null;
  const days = numbers.pulse.map((d) => d.label);
  const tiles = numbers.tiles.filter((t) => t.value > 0);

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
          <span className="hud-number font-display text-6xl font-extrabold leading-none tabular-nums sm:text-7xl">
            <CountUp value={numbers.total} grouped />
          </span>
          <span className="text-base text-ink-soft">
            interactions
            {numbers.people > 0 ? (
              <>
                {' '}
                from <b className="text-ink">{fmt(numbers.people)}</b> people
              </>
            ) : null}
          </span>
        </p>

        <ol className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map((t) => (
            <Tile key={t.key} tile={t} days={days} />
          ))}
          <li className="hud-panel tone-points col-span-2 flex flex-col justify-center p-4 sm:p-5">
            <p className="hud-label flex items-center gap-2 text-xs">
              <span aria-hidden="true" className="hud-dot shrink-0" />
              Points earned
            </p>
            <p className="hud-number mt-2 font-display text-5xl font-extrabold leading-none tabular-nums">
              <CountUp value={numbers.points.total} grouped />
            </p>
            {numbers.points.perPerson > 0 ? (
              <p className="mt-2 text-sm text-ink-soft">
                about <b className="text-ink">{fmt(numbers.points.perPerson)}</b> points per person
              </p>
            ) : null}
          </li>
        </ol>
      </div>
    </section>
  );
}

/** One family's count, with a small bar per event day. */
function Tile({ tile, days }: { tile: NumbersTile; days: string[] }) {
  const max = Math.max(1, ...tile.byDay);
  return (
    <li className={`hud-panel tone-${tile.tone} flex min-w-0 flex-col p-4`}>
      <p className="hud-label flex items-center gap-2 text-[0.68rem] leading-tight">
        <span aria-hidden="true" className="hud-dot shrink-0" />
        <span className="min-w-0">{tile.label}</span>
      </p>
      <p className="mt-2 font-display text-3xl font-extrabold leading-none tabular-nums text-ink sm:text-4xl">
        <CountUp value={tile.value} grouped />
      </p>
      <ol className="mt-auto flex items-end gap-1.5 pt-3" aria-label="By day">
        {tile.byDay.map((n, i) => (
          <li key={days[i] ?? i} className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="hud-bar-track" aria-hidden="true">
              <span className="hud-bar" style={{ height: `${Math.max(6, (n / max) * 100)}%` }} />
            </span>
            <span className="truncate text-[0.65rem] tabular-nums text-ink-soft">
              {(days[i] ?? '').replace(/^Day\s*/i, 'D')} · {fmt(n)}
            </span>
          </li>
        ))}
      </ol>
    </li>
  );
}
