'use client';

import { useState } from 'react';

import type { EventNumbers, PulseDay } from '../numbers';
import { CountUp } from './CountUp';

const fmt = (n: number) => n.toLocaleString('en-MY');

/**
 * "D&I Power Summit 2027 in numbers", one page for the projector. The
 * presenter steps through it from Stage control: 0 the headline total,
 * 1 the tiles, 2 the pulse of activity per hour with each day's total,
 * 3 the most liked photo and comment. Numbers count up as they appear.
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

  if (step === 0) {
    return (
      <div className="numbers-stage screen-fade relative flex h-full flex-col items-center justify-center text-center">
        {calm ? null : <span aria-hidden="true" className="numbers-grid" />}
        <p className="relative text-[clamp(1rem,min(1.8vw,3vh),2.4rem)] font-semibold uppercase tracking-[0.3em] text-primary">
          Thank you for taking part
        </p>
        <h2 className="relative mt-[2vh] text-[clamp(2rem,min(4.6vw,8vh),6.5rem)] font-extrabold leading-tight text-ink">
          {title}
        </h2>
        <p
          className={`numbers-hero relative mt-[4vh] text-[clamp(4rem,min(13vw,22vh),18rem)] font-extrabold leading-none tabular-nums ${fx}`}
        >
          <CountUp value={numbers.total} run={!calm} format={fmt} />
        </p>
        <p className="relative mt-[2vh] text-[clamp(1.2rem,min(2.4vw,4vh),3.2rem)] text-ink-soft">
          things shared, liked, said and answered
          {numbers.people > 0 ? ` by ${fmt(numbers.people)} of you` : ''}
        </p>
      </div>
    );
  }

  return (
    <div className="numbers-stage screen-fade relative flex h-full flex-col gap-[2vh]">
      {calm ? null : <span aria-hidden="true" className="numbers-grid" />}
      <header className="relative flex items-end justify-between gap-[2vw]">
        <h2 className="text-[clamp(1.4rem,min(3vw,5.2vh),4.2rem)] font-extrabold leading-tight text-ink">
          {title}
        </h2>
        <p className="shrink-0 text-right leading-tight">
          <span className="numbers-hero block text-[clamp(1.8rem,min(4vw,7vh),5.6rem)] font-extrabold tabular-nums">
            {fmt(numbers.total)}
          </span>
          <span className="text-[clamp(0.8rem,min(1.3vw,2.2vh),1.8rem)] text-ink-soft">
            interactions{numbers.people > 0 ? ` from ${fmt(numbers.people)} people` : ''}
          </span>
        </p>
      </header>

      <div className="relative grid min-h-0 flex-1 grid-cols-[1.75fr_1fr] gap-[1.6vw]">
        <div className="flex min-h-0 flex-col gap-[2vh]">
          <ol className="grid grid-cols-4 gap-[1vw]">
            {numbers.tiles.map((t, k) => (
              <li
                key={t.key}
                className={`numbers-tile rounded-2xl px-[1.1vw] py-[1.6vh] ${fx}`}
                style={run(1) ? { animationDelay: `${k * 90}ms` } : undefined}
              >
                <p className="text-[clamp(1.6rem,min(3.4vw,6vh),4.8rem)] font-extrabold leading-none tabular-nums text-ink">
                  <CountUp value={t.value} run={run(1)} format={fmt} />
                </p>
                <p className="mt-[0.8vh] text-[clamp(0.75rem,min(1.2vw,2.1vh),1.7rem)] font-semibold text-ink-soft">
                  {t.label}
                </p>
              </li>
            ))}
          </ol>
          <section
            className={`numbers-panel flex min-h-0 flex-1 flex-col rounded-2xl p-[1.2vw] ${step >= 2 ? fx : 'invisible'}`}
            aria-hidden={step < 2}
          >
            <div className="flex items-baseline justify-between gap-[1vw]">
              <h3 className="text-[clamp(0.9rem,min(1.6vw,2.8vh),2.2rem)] font-bold text-ink">
                The pulse: activity per hour
              </h3>
              {numbers.peak ? (
                <p className="text-[clamp(0.75rem,min(1.2vw,2.1vh),1.7rem)] text-ink-soft">
                  Busiest hour:{' '}
                  <span className="font-bold text-ink">
                    {numbers.peak.label} · {fmt(numbers.peak.count)}
                  </span>
                </p>
              ) : null}
            </div>
            {step >= 2 ? <Pulse days={numbers.pulse} draw={run(2)} /> : null}
          </section>
        </div>

        <div
          className={`flex min-h-0 flex-col gap-[2vh] ${step >= 3 ? '' : 'invisible'}`}
          aria-hidden={step < 3}
        >
          {step >= 3 ? <Highlights numbers={numbers} fx={fx} /> : null}
        </div>
      </div>
    </div>
  );
}

/** One line across the event days, an hour per point, with each day's total above it. */
function Pulse({ days, draw }: { days: PulseDay[]; draw: boolean }) {
  const points = days.flatMap((d) => d.hours);
  const max = Math.max(1, ...points);
  const n = points.length;
  const x = (i: number) => (n <= 1 ? 0 : (i / (n - 1)) * 1000);
  const y = (v: number) => 190 - (v / max) * 175;
  const line = points.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  const area = `${line.join(' ')} L1000,200 L0,200 Z`;
  const per = days[0]?.hours.length ?? 1;
  const summary = days.map((d) => `${d.label}: ${fmt(d.total)}`).join(', ');

  return (
    <div className="mt-[1.2vh] flex min-h-0 flex-1 flex-col">
      <ol
        className="grid"
        style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
      >
        {days.map((d) => (
          <li key={d.id} className="border-l border-line/60 pl-[0.8vw] first:border-l-0 first:pl-0">
            <span className="block text-[clamp(0.75rem,min(1.15vw,2vh),1.6rem)] font-semibold text-ink-soft">
              {d.label}
            </span>
            <span className="block text-[clamp(1.1rem,min(2.2vw,3.8vh),3rem)] font-extrabold tabular-nums text-ink">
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
              <stop offset="0%" stopColor="var(--c-primary)" stopOpacity="0.45" />
              <stop offset="100%" stopColor="var(--c-primary)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {/* A faint line where each day starts. */}
          {days.slice(1).map((d, i) => (
            <line
              key={d.id}
              x1={x((i + 1) * per - 0.5)}
              x2={x((i + 1) * per - 0.5)}
              y1="0"
              y2="200"
              className="stroke-line"
              strokeDasharray="4 6"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={area} fill="url(#pulse-fill)" />
          <path
            d={line.join(' ')}
            fill="none"
            stroke="var(--c-primary)"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
    </div>
  );
}

/** The most liked photo and the most liked session comment. */
function Highlights({ numbers, fx }: { numbers: EventNumbers; fx: string }) {
  const { topPhoto, topComment } = numbers;
  return (
    <>
      {topPhoto ? (
        <figure
          className={`numbers-panel relative min-h-0 flex-[3] overflow-hidden rounded-2xl ${fx}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/photos/${topPhoto.id}`}
            alt={topPhoto.caption || 'The most liked photo'}
            className="absolute inset-0 size-full object-cover"
          />
          <p className="absolute left-[0.8vw] top-[0.8vw] rounded-full bg-primary px-[0.9vw] py-[0.4vh] text-[clamp(0.75rem,min(1.2vw,2.1vh),1.7rem)] font-bold text-on-primary shadow-lg">
            Most liked photo · {fmt(topPhoto.likes)} likes
          </p>
          {topPhoto.caption || topPhoto.by ? (
            <figcaption className="absolute inset-x-0 bottom-0 scrim-b px-[1vw] pt-[4vh] pb-[1.2vh] text-[clamp(0.8rem,min(1.3vw,2.2vh),1.8rem)] font-semibold text-white">
              <span className="line-clamp-2">{topPhoto.caption}</span>
              {topPhoto.by ? (
                <span className="block font-normal opacity-90">{topPhoto.by}</span>
              ) : null}
            </figcaption>
          ) : null}
        </figure>
      ) : null}
      {topComment ? (
        <blockquote
          className={`numbers-panel min-h-0 flex-[2] rounded-2xl p-[1.2vw] ${fx}`}
          style={fx ? { animationDelay: '250ms' } : undefined}
        >
          <p className="text-[clamp(0.75rem,min(1.2vw,2.1vh),1.7rem)] font-bold text-primary">
            Most liked comment · {fmt(topComment.likes)} likes
          </p>
          <p className="mt-[1vh] line-clamp-4 text-[clamp(1rem,min(1.7vw,2.9vh),2.4rem)] font-semibold leading-snug text-ink">
            “{topComment.text}”
          </p>
          <footer className="mt-[1vh] text-[clamp(0.75rem,min(1.15vw,2vh),1.6rem)] text-ink-soft">
            {topComment.name}
            {topComment.sessionTitle ? ` · ${topComment.sessionTitle}` : ''}
          </footer>
        </blockquote>
      ) : null}
      {!topPhoto && !topComment ? (
        <p className="numbers-panel rounded-2xl p-[1.2vw] text-ink-soft">No likes yet.</p>
      ) : null}
    </>
  );
}
