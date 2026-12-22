import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';
import { getEventConfig } from '@/lib/config';
import { wallClockInZone } from '@/lib/time';

import { saveFinalStandings, setFinalShown } from '../actions';
import { finalScoreboard, lastFreezeAt, readFinal } from '../server';

/** An instant as "YYYY-MM-DDTHH:MM:SS" in the event's time zone, for a time field. */
function localSeconds(iso: string, timezone: string): string {
  const at = new Date(iso);
  const { date, minutes } = wallClockInZone(timezone, at);
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  const ss = String(at.getUTCSeconds()).padStart(2, '0');
  return `${date}T${hh}:${mm}:${ss}`;
}

/** "Wed 16 Dec, 15:41:37", in the event's time zone. */
function fullTime(iso: string, timezone: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: timezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * After the closing: the standings as they were revealed, kept apart from
 * the live points, and a switch to show them to everyone on the leaderboard.
 */
export async function FinalLeaderboardCard() {
  const config = getEventConfig();
  const tz = config.event.timezone;
  const [{ final, shown }, frozeAt] = await Promise.all([readFinal(), lastFreezeAt()]);
  const top = final ? (await finalScoreboard(final)).people.slice(0, 15) : [];
  const defaultAt = final?.at ?? frozeAt ?? new Date().toISOString();

  return (
    <section
      id="final-leaderboard"
      aria-labelledby="final-leaderboard-h"
      className={cardClass('scroll-mt-24 p-5')}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="final-leaderboard-h" className="font-bold text-ink">
          Final leaderboard
        </h2>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
            shown ? 'bg-success text-canvas' : 'border border-line text-ink'
          }`}
        >
          {shown ? 'Shown to everyone' : 'Hidden'}
        </span>
      </div>
      <p className="mt-1 text-sm text-ink-soft">
        The standings as they were revealed, kept apart from the live points. When shown, the
        Leaderboard page lists everyone&apos;s final points.
      </p>

      {final ? (
        <>
          <p className="mt-3 text-sm text-ink">
            Saved as at <b>{fullTime(final.at, tz)}</b>.
          </p>
          <details className="mt-2" open={!shown}>
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">
              Check the top places match the reveal
            </summary>
            <ol className="mt-2 max-w-md text-sm">
              {top.map((row) => (
                <li
                  key={row.attendeeId}
                  className="flex justify-between gap-3 border-b border-line py-1"
                >
                  <span className="min-w-0 truncate text-ink">
                    <span className="tabular-nums text-ink-soft">{row.rank}.</span> {row.name}
                  </span>
                  <span className="font-semibold tabular-nums text-ink">{row.points}</span>
                </li>
              ))}
            </ol>
          </details>
          <form action={setFinalShown} className="mt-4">
            <input type="hidden" name="show" value={shown ? 'off' : 'on'} />
            <button type="submit" className={buttonClass(shown ? 'secondary' : 'primary', 'md')}>
              {shown ? 'Hide the final leaderboard' : 'Show the final leaderboard to everyone'}
            </button>
          </form>
        </>
      ) : (
        <p className="mt-3 text-sm text-ink">No final standings saved yet.</p>
      )}

      <details className="mt-4" open={!final}>
        <summary className="cursor-pointer text-sm font-semibold text-primary">
          {final ? 'Rebuild them for another time…' : 'Rebuild them from the freeze…'}
        </summary>
        <form action={saveFinalStandings} className="mt-3 space-y-2">
          <label htmlFor="final-at" className="block text-sm font-semibold text-ink">
            Count everything done up to (event time)
          </label>
          <input
            id="final-at"
            name="at"
            type="datetime-local"
            step={1}
            required
            defaultValue={localSeconds(defaultAt, tz)}
            className={fieldClass('max-w-xs')}
          />
          <p className="max-w-md text-sm text-ink-soft">
            {frozeAt ? `Filled in with the last freeze, ${fullTime(frozeAt, tz)}. ` : ''}
            Things removed since, and likes on talk comments (they carry no time), may make a point
            or two of difference.
          </p>
          <button type="submit" className={buttonClass('primary', 'md')}>
            Save as the final leaderboard
          </button>
        </form>
      </details>
    </section>
  );
}
