/**
 * Which day's attendance to show. Server only.
 *
 * People only scan on the first day, so a later day with no check-ins would
 * read "0 arrived". Then this picks the earlier day with the most check-ins
 * (Day 1) instead. As soon as anyone is scanned today, today is shown again.
 */
import { getData } from '@/data';
import type { Day } from '@/lib/event-schema';

export async function bestCheckInDay<D extends Pick<Day, 'id' | 'date'>>(
  days: D[],
  today: D | null,
): Promise<D | null> {
  if (!today) return null;
  const data = getData();
  const own = await data.checkIns.headcount(today.id).catch(() => null);
  if (!own || own.arrived > 0) return today;
  const earlier = days.filter((d) => d.date < today.date);
  const counts = await Promise.all(
    earlier.map((d) =>
      data.checkIns
        .headcount(d.id)
        .then((h) => h.arrived)
        .catch(() => 0),
    ),
  );
  let best: D = today;
  let most = 0;
  counts.forEach((n, i) => {
    if (n > most) {
      most = n;
      best = earlier[i]!;
    }
  });
  return best;
}
