'use client';

import { useState } from 'react';

import { FIRST_HOUR, type EventNumbers, type NumbersTile, type PulseDay } from '../numbers';
import { CountUp } from './CountUp';

const fmt = (n: number) => n.toLocaleString('en-MY');

/**
 * "D&I Power Summit 2027 in numbers", one page for the projector, dressed
 * as a control-room display in the theme's colours: cyan for photos, blue
 * for talks, green for feedback and polls, gold for points. The presenter
 * steps through it from Stage control: 0 the headline total, 1 the tiles,
 * 2 the pulse of activity per hour, 3 the highlights. Numbers count up as
 * they appear. No photos here: the top photos come next on their own.
 */
export function NumbersView({
  title,
  step,
  calm,
  numbers,
}: {
  title: string;
  step: number;
  calm: boolean;
  numbers: EventNumbers;
}) {
  // Whatever is on screen when the projector opens shows at once, without counting:
  // a part counts up only when it appears after that.
  const [quietTo] = useState(step);
  const run = (stage: number) => !calm && stage > quietTo;
  const fx = calm ? '' : 'numbers-fx';
  const dayLabels = numbers.pulse.map((d) => d.label);

  if (step === 0) {
    return (
      <div className="numbers-stage screen-fade relative flex h-full flex-col items-center justify-center text-center">
        {calm ? null : <Backdrop />}
        <p className="hud-eyebrow relative text-[clamp(0.9rem,min(1.6vw,2.8vh),2.2rem)]">
          Thank you for taking part
        </p>
        <h2 className="relative mt-[1.5vh] text-[clamp(2rem,min(4.4vw,7.6vh),6.2rem)] font-extrabold leading-tight text-ink">
          {title}
        </h2>
        <div className="relative mt-[3vh] grid place-items-center">
          {calm ? null : (
            <span aria-hidden="true" className="hud-rings">
              <span />
              <span />
              <span />
            </span>
          )}
          <p className="hud-number relative text-[clamp(4rem,min(12vw,21vh),17rem)] font-extrabold leading-none tabular-nums">
            <CountUp value={numbers.total} run={!calm} format={fmt} />
          </p>
        </div>
        <p className="relative mt-[3vh] text-[clamp(1.1rem,min(2.2vw,3.8vh),3rem)] text-ink-soft">
          things shared, liked, said and answered
          {numbers.people > 0 ? (
            <>
              {' '}
              by <span className="font-bold text-ink">{fmt(numbers.people)}</span> of you
            </>
          ) : null}
        </p>
      </div>
    );
  }

  return (
    <div className="numbers-stage screen-fade relative flex h-full flex-col gap-[1.8vh]">
      {calm ? null : <Backdrop />}
      <header className="relative flex items-end justify-between gap-[2vw]">
        <div>
          <p className="hud-eyebrow text-[clamp(0.7rem,min(1.1vw,1.9vh),1.5rem)]">
            Summit engagement · {numbers.pulse.length} days
          </p>
          <h2 className="mt-[0.6vh] text-[clamp(1.4rem,min(2.8vw,4.8vh),4rem)] font-extrabold leading-tight text-ink">
            {title}
          </h2>
        </div>
        <p className="shrink-0 text-right leading-tight">
          <span className="hud-number block text-[clamp(1.8rem,min(4vw,7vh),5.6rem)] font-extrabold tabular-nums">
            {fmt(numbers.total)}
          </span>
          <span className="text-[clamp(0.8rem,min(1.3vw,2.2vh),1.8rem)] text-ink-soft">
            interactions
            {numbers.people > 0 ? ` from ${fmt(numbers.people)} people` : ''}
          </span>
        </p>
      </header>

      <div className="relative grid min-h-0 flex-1 grid-cols-[2.1fr_1fr] gap-[1.4vw]">
        <div className="flex min-h-0 flex-col gap-[1.8vh]">
          <ol className="grid grid-cols-4 gap-[0.9vw]">
            {numbers.tiles.map((t, k) => (
              <Tile
                key={t.key}
                tile={t}
                days={dayLabels}
                run={run(1)}
                fx={fx}
                delay={run(1) ? k * 90 : 0}
                people={numbers.people}
              />
            ))}
          </ol>
          <section
            className={`hud-panel tone-photos flex min-h-0 flex-1 flex-col px-[1.2vw] py-[1.4vh] ${step >= 2 ? fx : 'invisible'}`}
            aria-hidden={step < 2}
          >
            <h3 className="hud-label text-[clamp(0.75rem,min(1.2vw,2.1vh),1.7rem)]">
              The pulse · activity per hour
            </h3>
            {step >= 2 ? <Pulse days={numbers.pulse} draw={run(2)} /> : null}
          </section>
        </div>

        <div
          className={`flex min-h-0 flex-col gap-[1.8vh] ${step >= 3 ? '' : 'invisible'}`}
          aria-hidden={step < 3}
        >
          {step >= 3 ? <Highlights numbers={numbers} fx={fx} /> : null}
        </div>
      </div>
    </div>
  );
}

/** A slow drifting grid, two soft glows in the theme colours and a scan line. */
function Backdrop() {
  return (
    <span aria-hidden="true" className="hud-backdrop">
      <span className="numbers-grid" />
      <span className="hud-glow hud-glow-a" />
      <span className="hud-glow hud-glow-b" />
      <span className="hud-scan" />
    </span>
  );
}

function Tile({
  tile,
  days,
  run,
  fx,
  delay,
  people,
}: {
  tile: NumbersTile;
  days: string[];
  run: boolean;
  fx: string;
  delay: number;
  people: number;
}) {
  const max = Math.max(1, ...(tile.byDay ?? []));
  return (
    <li
      className={`hud-panel hud-tile tone-${tile.tone} flex flex-col px-[1vw] py-[1.4vh] ${fx}`}
      style={fx ? { animationDelay: `${delay}ms` } : undefined}
    >
      <p className="hud-label flex items-center gap-[0.5vw] text-[clamp(0.6rem,min(0.9vw,1.6vh),1.3rem)] tracking-[0.04em]">
        <span aria-hidden="true" className="hud-dot shrink-0" />
        <span className="truncate">{tile.label}</span>
      </p>
      <p className="mt-[0.8vh] text-[clamp(1.6rem,min(3.2vw,5.6vh),4.6rem)] font-extrabold leading-none tabular-nums text-ink">
        <CountUp value={tile.value} run={run} format={fmt} />
      </p>
      {tile.byDay ? (
        // Each day's share, as small bars: the tallest day fills the space.
        <ol className="mt-auto flex items-end gap-[0.4vw] pt-[1vh]" aria-label="By day">
          {tile.byDay.map((n, i) => (
            <li key={days[i] ?? i} className="flex min-w-0 flex-1 flex-col gap-[0.4vh]">
              <span className="hud-bar-track" aria-hidden="true">
                <span
                  className={`hud-bar ${run ? 'hud-bar-grow' : ''}`}
                  style={{ height: `${Math.max(6, (n / max) * 100)}%` }}
                />
              </span>
              <span className="truncate text-[clamp(0.55rem,min(0.8vw,1.4vh),1.1rem)] tabular-nums text-ink-soft">
                {(days[i] ?? '').replace(/^Day\s*/i, 'D')} · {fmt(n)}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-auto pt-[1vh] text-[clamp(0.6rem,min(0.9vw,1.6vh),1.2rem)] text-ink-soft">
          {people > 0 ? `across ${fmt(people)} people` : 'across the summit'}
        </p>
      )}
    </li>
  );
}

/** One glowing line across the event days, an hour per point, with each day's total. */
function Pulse({ days, draw }: { days: PulseDay[]; draw: boolean }) {
  const points = days.flatMap((d) => d.hours);
  const max = Math.max(1, ...points);
  const n = points.length;
  const x = (i: number) => (n <= 1 ? 0 : (i / (n - 1)) * 1000);
  const y = (v: number) => 190 - (v / max) * 170;
  const line = points.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  const area = `${line.join(' ')} L1000,200 L0,200 Z`;
  const per = days[0]?.hours.length ?? 1;
  const peakAt = points.indexOf(Math.max(...points));
  const summary = days.map((d) => `${d.label}: ${fmt(d.total)}`).join(', ');
  // Hour marks under each day: 9am, 12pm, 3pm, 6pm, 9pm.
  const ticks = [9, 12, 15, 18, 21].filter((h) => h - FIRST_HOUR < per);
  const hourName = (h: number) => (h === 12 ? '12pm' : h < 12 ? `${h}am` : `${h - 12}pm`);

  return (
    <div className="mt-[1vh] flex min-h-0 flex-1 flex-col">
      <ol
        className="grid"
        style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
      >
        {days.map((d) => (
          <li key={d.id} className="flex items-baseline gap-[0.6vw]">
            <span className="text-[clamp(0.75rem,min(1.15vw,2vh),1.6rem)] font-semibold text-ink-soft">
              {d.label}
            </span>
            <span className="text-[clamp(1.1rem,min(2.1vw,3.6vh),2.9rem)] font-extrabold tabular-nums text-ink">
              {fmt(d.total)}
            </span>
          </li>
        ))}
      </ol>
      {/* The line draws itself from left to right as it appears. */}
      <div className={`relative mt-[1vh] min-h-0 flex-1 ${draw ? 'pulse-reveal' : ''}`}>
        <svg
          role="img"
          aria-label={`Activity per hour across the summit. ${summary}.`}
          viewBox="0 0 1000 200"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          <defs>
            <linearGradient id="pulse-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--c-accent)" stopOpacity="0.5" />
              <stop offset="100%" stopColor="var(--c-accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {/* Faint guides at a quarter, half and three quarters of the busiest hour. */}
          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={f}
              x1="0"
              x2="1000"
              y1={y(max * f)}
              y2={y(max * f)}
              className="hud-guide"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {/* A dashed line where each day starts. */}
          {days.slice(1).map((d, i) => (
            <line
              key={d.id}
              x1={x((i + 1) * per - 0.5)}
              x2={x((i + 1) * per - 0.5)}
              y1="0"
              y2="200"
              className="hud-divider"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={area} fill="url(#pulse-fill)" />
          <path
            d={line.join(' ')}
            fill="none"
            className="hud-line"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {/* The busiest hour, marked with a glowing dot. */}
        {points[peakAt] ? (
          <span
            aria-hidden="true"
            className="hud-peak"
            style={{ left: `${x(peakAt) / 10}%`, top: `${y(points[peakAt]!) / 2}%` }}
          />
        ) : null}
      </div>
      <ol
        aria-hidden="true"
        className="mt-[0.6vh] grid"
        style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
      >
        {days.map((d) => (
          <li key={d.id} className="relative h-[2.2vh]">
            {ticks.map((h) => (
              <span
                key={h}
                className="absolute -translate-x-1/2 text-[clamp(0.55rem,min(0.8vw,1.4vh),1.1rem)] text-ink-soft"
                style={{ left: `${((h - FIRST_HOUR) / per) * 100}%` }}
              >
                {hourName(h)}
              </span>
            ))}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The busiest hour, the most talked-about session and the most liked comment. */
function Highlights({ numbers, fx }: { numbers: EventNumbers; fx: string }) {
  const { peak, topSession, topComment } = numbers;
  const card = 'hud-panel flex flex-col px-[1.2vw] py-[1.6vh]';
  return (
    <>
      {peak ? (
        <section className={`${card} tone-live ${fx}`}>
          <h3 className="hud-label text-[clamp(0.7rem,min(1.1vw,1.9vh),1.5rem)]">
            <span aria-hidden="true" className="hud-dot" /> Busiest hour
          </h3>
          <p className="mt-[0.8vh] text-[clamp(1.4rem,min(2.6vw,4.6vh),3.6rem)] font-extrabold leading-tight text-ink">
            {peak.label}
          </p>
          <p className="text-[clamp(0.8rem,min(1.2vw,2.1vh),1.7rem)] text-ink-soft">
            {fmt(peak.count)} interactions in one hour
          </p>
        </section>
      ) : null}
      {topSession ? (
        <section
          className={`${card} tone-talks ${fx}`}
          style={fx ? { animationDelay: '200ms' } : undefined}
        >
          <h3 className="hud-label text-[clamp(0.7rem,min(1.1vw,1.9vh),1.5rem)]">
            <span aria-hidden="true" className="hud-dot" /> Most talked-about session
          </h3>
          <p className="mt-[0.8vh] line-clamp-2 text-[clamp(1rem,min(1.7vw,2.9vh),2.4rem)] font-bold leading-snug text-ink">
            {topSession.title}
          </p>
          <p className="text-[clamp(0.8rem,min(1.2vw,2.1vh),1.7rem)] text-ink-soft">
            {fmt(topSession.comments)} comments
          </p>
        </section>
      ) : null}
      {topComment ? (
        <blockquote
          className={`${card} tone-points min-h-0 flex-1 ${fx}`}
          style={fx ? { animationDelay: '400ms' } : undefined}
        >
          <p className="hud-label text-[clamp(0.7rem,min(1.1vw,1.9vh),1.5rem)]">
            <span aria-hidden="true" className="hud-dot" /> Most liked comment ·{' '}
            {fmt(topComment.likes)} likes
          </p>
          <p className="mt-[1.2vh] line-clamp-5 text-[clamp(1.1rem,min(1.9vw,3.4vh),2.8rem)] font-semibold leading-snug text-ink">
            “{topComment.text}”
          </p>
          <footer className="mt-auto pt-[1vh] text-[clamp(0.7rem,min(1.05vw,1.85vh),1.5rem)] text-ink-soft">
            {topComment.name}
            {topComment.sessionTitle ? ` · ${topComment.sessionTitle}` : ''}
          </footer>
        </blockquote>
      ) : null}
      {!peak && !topSession && !topComment ? (
        <p className="hud-panel tone-photos p-[1.2vw] text-ink-soft">Nothing to highlight yet.</p>
      ) : null}
    </>
  );
}
