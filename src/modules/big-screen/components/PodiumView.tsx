'use client';

import { useEffect, useRef, useState } from 'react';

import { playDrumRoll, playFanfare, playImpact, playPing } from '@/modules/lucky-draw/sound';
import { Icon } from '@/components/icons';
import { Confetti } from '@/modules/lucky-draw/components/LuckyDrawSpinner';

export type PodiumPlace = {
  rank: number;
  points: number;
  people: { id: string; name: string; department: string; contributor?: string }[];
};

const ORDINAL: Record<number, string> = { 1: '1st', 2: '2nd', 3: '3rd' };
const ordinal = (n: number) => ORDINAL[n] ?? `${n}th`;
// Gold, silver and bronze for each step and its medal.
const MEDAL: Record<number, string> = { 1: 'gold', 2: 'silver', 3: 'bronze' };

/**
 * Kahoot style reveal, all on one screen. The top three stand on gold, silver
 * and bronze steps; places 4 and below (for the top 5 or 10) are cards under
 * them. Stage control or the VIP reveal page shows it in stages: places 4 and
 * below all at once, then 3rd, 2nd and the champion, each after a drum roll
 * and a spotlight sweep. The champion gets a crown, gold rays and confetti.
 * Nothing plays on first paint, so a reloaded projector stays quiet.
 */
export function PodiumView({
  places,
  revealed,
  size,
  calm,
}: {
  places: PodiumPlace[];
  revealed: number;
  size: number;
  calm: boolean;
}) {
  // What is on screen lags what the MC pressed, so a drum roll can build first.
  const [shown, setShown] = useState(revealed);
  // Places already out when the page opened (or after going back) don't count up again.
  const [quiet, setQuiet] = useState(revealed);
  const [suspense, setSuspense] = useState<number | null>(null); // rank being rolled for
  const [flash, setFlash] = useState(0); // counts up on each hit, to restart the flash
  const [shake, setShake] = useState(false);
  const [waves, setWaves] = useState(1); // the champion gets more than one wave of confetti
  const roll = useRef<number | null>(null);
  const mounted = useRef(true);

  const firstShown = places.length - shown; // index of the first revealed place
  const isOut = (i: number) => i >= firstShown;
  const isNew = (i: number) => !calm && i < places.length - quiet;
  const winnerOut = shown >= places.length && places.length > 0;
  const restCount = places.filter((p) => p.rank > 3).length;

  useEffect(() => {
    if (mounted.current) {
      mounted.current = false; // a reloaded projector shows where it was, quietly
      return;
    }
    if (revealed === shown || suspense !== null) return; // caught up, or already rolling
    // Every change of state happens in a timer callback, never in the effect body.
    if (revealed < shown) {
      const t = window.setTimeout(() => {
        setShown(revealed);
        setQuiet(revealed);
      }, 0);
      return () => window.clearTimeout(t);
    }
    const next = places[places.length - shown - 1];
    const rank = next?.rank ?? 99;
    if (!next || calm || rank > 3) {
      // Places 4 and below come out together, as one stage.
      const target = next && !calm ? Math.min(revealed, restCount) : revealed;
      const t = window.setTimeout(() => {
        if (next && !calm) playPing(4);
        setShown(Math.max(target, shown + 1));
      }, 0);
      return () => window.clearTimeout(t);
    }
    // A podium step: roll the drums, then reveal. The winner's roll is the longest.
    const seconds = rank === 1 ? 4.6 : rank === 2 ? 2.8 : 2.2;
    const start = window.setTimeout(() => {
      setSuspense(rank);
      playDrumRoll(seconds, rank === 1);
      roll.current = window.setTimeout(() => {
        playImpact(rank === 1);
        if (rank === 1) {
          window.setTimeout(playFanfare, 350);
          window.setTimeout(() => setWaves(2), 2600);
          window.setTimeout(() => setWaves(3), 5200);
        }
        setSuspense(null);
        setShown((n) => n + 1);
        setFlash((n) => n + 1);
        setShake(true);
        window.setTimeout(() => setShake(false), rank === 1 ? 1100 : 600);
      }, seconds * 1000);
    }, 0);
    return () => window.clearTimeout(start);
  }, [revealed, shown, suspense, places, calm, restCount]);

  useEffect(
    () => () => {
      if (roll.current !== null) window.clearTimeout(roll.current);
    },
    [],
  );

  if (places.length === 0) {
    return (
      <p className="screen-fade text-[clamp(1.2rem,2.4vw,3rem)] text-ink-soft">
        No points yet, so there is nothing to reveal.
      </p>
    );
  }

  const top = places.map((p, i) => ({ p, i })).filter(({ p }) => p.rank <= 3);
  const rest = places.map((p, i) => ({ p, i })).filter(({ p }) => p.rank > 3);
  const hasRest = rest.length > 0;
  // The podium fills the screen; it shares it with the cards for a top 5 or 10.
  const bars: Record<number, string> = hasRest
    ? { 1: 'h-[25vh]', 2: 'h-[18.5vh]', 3: 'h-[13vh]' }
    : { 1: 'h-[38vh]', 2: 'h-[27vh]', 3: 'h-[18vh]' };
  const fx = calm ? '' : 'podium-fx';
  // Cards run from the best of the rest (4th) to the last place, left to right.
  const restPeople = rest
    .flatMap(({ p, i }) => p.people.map((person) => ({ p, i, person })))
    .sort((a, b) => a.p.rank - b.p.rank);
  const n = restPeople.length;
  const cardCols = n <= 4 ? n : n <= 8 ? 4 : n <= 10 ? 5 : 6;

  // Podium order: 2nd, 1st, 3rd, the way it stands. A tie can leave a gap.
  const standing = [2, 1, 3]
    .map((rank) => top.find(({ p }) => p.rank === rank))
    .filter((x): x is { p: PodiumPlace; i: number } => x !== undefined);

  return (
    <div
      className={`screen-fade relative flex h-full flex-col overflow-hidden ${shake && !calm ? 'podium-shake' : ''}`}
    >
      {/* Later waves keep the confetti going for the champion. */}
      {winnerOut && !calm ? Array.from({ length: waves }, (_, w) => <Confetti key={w} />) : null}
      {/* The room goes dark and spotlights sweep while the drums roll. */}
      {suspense !== null && !calm ? (
        <div
          aria-hidden="true"
          className={`podium-dim pointer-events-none absolute inset-0 z-10 overflow-hidden ${suspense === 1 ? 'podium-dim-winner' : ''}`}
        >
          <span className={`podium-beam ${suspense === 1 ? 'podium-beam-fast' : ''}`} />
          <span
            className={`podium-beam podium-beam-two ${suspense === 1 ? 'podium-beam-fast' : ''}`}
          />
        </div>
      ) : null}
      {flash > 0 && !calm ? (
        <div
          key={flash}
          aria-hidden="true"
          className="podium-flash pointer-events-none absolute inset-0 z-20 bg-white"
        />
      ) : null}
      <h2 className="podium-title text-center text-[clamp(1.4rem,min(3.4vw,6vh),4.6rem)] font-extrabold leading-tight">
        Power Summit 2027 Champions!
      </h2>
      <p className="sr-only">Top {size}</p>

      <ol className="mt-[1vh] flex min-h-0 flex-1 items-end justify-center gap-[1.4vw] px-[2vw]">
        {standing.map(({ p: place, i }) => {
          const out = isOut(i);
          const crowd = place.people.length;
          const first = place.rank === 1;
          const medal = MEDAL[place.rank];
          const width = standing.length === 1 ? 'w-[50%]' : first ? 'w-[34%]' : 'w-[30%]';
          const nameSize =
            crowd > 4
              ? 'text-[clamp(0.85rem,min(1.5vw,2.5vh),2rem)]'
              : crowd > 1
                ? 'text-[clamp(1rem,min(1.9vw,3.2vh),2.6rem)]'
                : first
                  ? 'text-[clamp(1.4rem,min(3vw,5.4vh),4.2rem)]'
                  : 'text-[clamp(1.2rem,min(2.4vw,4.4vh),3.4rem)]';
          const cols = crowd > 4 ? 'grid-cols-3' : crowd > 1 ? 'grid-cols-2' : 'grid-cols-1';
          return (
            <li key={place.rank} className={`relative flex flex-col justify-end ${width}`}>
              {out && first && !calm ? <span aria-hidden="true" className="podium-rays" /> : null}
              <div className="relative mb-[1vh] text-center">
                {out ? (
                  <div className={`${fx} podium-pop`} key={`out-${place.rank}`}>
                    {first ? (
                      <p
                        aria-hidden="true"
                        className={`text-[clamp(2.4rem,min(6vw,10vh),8rem)] leading-none ${calm ? '' : 'crown-bob'}`}
                      >
                        <Icon
                          name="crown"
                          className="podium-crown mx-auto size-[1em] text-gold"
                          filled
                        />
                      </p>
                    ) : null}
                    <ul className={`grid gap-x-[1.2vw] gap-y-[0.8vh] ${cols}`}>
                      {place.people.map((person) => (
                        <li key={person.id} className="leading-tight">
                          <p className={`font-bold text-ink ${nameSize}`}>{person.name}</p>
                          <p className="text-[clamp(0.8rem,min(1.3vw,2.2vh),1.8rem)] text-ink-soft">
                            {person.department}
                          </p>
                          {person.contributor && crowd <= 4 ? (
                            <p className="mt-[0.3vh] text-[clamp(0.75rem,min(1.15vw,2vh),1.6rem)] font-semibold text-primary">
                              {person.contributor}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p
                    className={`pt-[4vh] text-[clamp(2rem,min(5vw,8vh),6rem)] font-bold ${
                      suspense === place.rank && !calm
                        ? 'podium-suspense relative z-20 text-primary'
                        : 'text-ink-soft/60'
                    }`}
                  >
                    ?
                  </p>
                )}
              </div>
              <div
                className={[
                  'podium-step relative flex flex-col items-center justify-start gap-[0.6vh] rounded-t-2xl pt-[1.4vh] font-bold leading-none',
                  bars[place.rank],
                  out ? `podium-step-${medal} ${fx} podium-rise` : 'podium-step-off',
                  out && first && !calm ? 'winner-glow' : '',
                ].join(' ')}
              >
                <span
                  aria-hidden="true"
                  className={`podium-medal grid shrink-0 place-items-center rounded-full ${
                    first
                      ? 'size-[clamp(2.4rem,min(5vw,8.5vh),7rem)] text-[clamp(1.3rem,min(2.8vw,4.6vh),3.8rem)]'
                      : 'size-[clamp(2rem,min(3.8vw,6.4vh),5.4rem)] text-[clamp(1.1rem,min(2.2vw,3.6vh),3rem)]'
                  } ${out ? `podium-medal-${medal}` : 'podium-medal-off'}`}
                >
                  {place.rank}
                </span>
                <span className="sr-only">{ordinal(place.rank)}</span>
                {out ? (
                  <span className="text-[clamp(0.9rem,min(1.7vw,3vh),2.4rem)] tabular-nums">
                    <CountUp value={place.points} run={isNew(i)} /> points
                    {crowd > 1 ? `, ${crowd} tied` : ''}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      {hasRest ? (
        <ol
          className="mt-[1.6vh] grid shrink-0 gap-[0.8vw] px-[1vw]"
          style={{ gridTemplateColumns: `repeat(${cardCols}, minmax(0, 1fr))` }}
        >
          {/* One card for each person: three tied for 8th show 8th three times. */}
          {restPeople.map(({ p: place, i, person }, k) => {
            const out = isOut(i);
            return (
              <li
                key={`${place.rank}-${person.id}`}
                className={[
                  'podium-card flex min-w-0 items-center gap-[0.8vw] rounded-xl px-[0.9vw] py-[1vh]',
                  out ? `podium-card-on ${fx} card-in` : 'podium-card-off',
                ].join(' ')}
                style={out && isNew(i) ? { animationDelay: `${k * 120}ms` } : undefined}
              >
                <span className="podium-card-rank grid size-[clamp(1.8rem,min(3.2vw,5.4vh),4.4rem)] shrink-0 place-items-center rounded-full text-[clamp(0.95rem,min(1.7vw,2.9vh),2.3rem)] font-bold tabular-nums">
                  {place.rank}
                </span>
                {out ? (
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-[clamp(0.9rem,min(1.45vw,2.5vh),2rem)] font-semibold text-ink">
                      {person.name}
                    </span>
                    <span className="block truncate text-[clamp(0.7rem,min(1vw,1.8vh),1.4rem)] text-ink-soft">
                      {person.department} ·{' '}
                      <span className="tabular-nums">
                        <CountUp value={place.points} run={isNew(i)} /> pts
                      </span>
                    </span>
                    {person.contributor ? (
                      <span className="block truncate text-[clamp(0.65rem,min(0.95vw,1.7vh),1.3rem)] font-semibold text-primary">
                        {person.contributor}
                      </span>
                    ) : null}
                  </span>
                ) : (
                  <span className="text-[clamp(0.95rem,min(1.6vw,2.7vh),2.1rem)] text-ink-soft/60">
                    ?
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}

/** Counts up from 0 to the points once, on reveal. Shows the number at once otherwise. */
function CountUp({ value, run }: { value: number; run: boolean }) {
  const [n, setN] = useState(run ? 0 : value);
  useEffect(() => {
    if (!run) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const t = window.setTimeout(() => setN(value), 0);
      return () => window.clearTimeout(t);
    }
    const start = performance.now();
    const ms = 1400;
    let frame = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      setN(Math.round(value * (1 - Math.pow(1 - k, 3))));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, run]);
  return <>{run ? n : value}</>;
}
