/**
 * The highlights under "in numbers" on Home after the event: the most liked
 * photo, and who shared and commented the most. Server only. Kept for a
 * minute, so a busy Home does not count them again on every visit.
 */
import { getData } from '@/data';
import { getEventConfig } from '@/lib/config';
import { photoLikes } from '@/modules/photos/social';
import { posterNames } from '@/modules/photos/posters';
import { loadScoreboard } from '@/modules/points/server';

export type HomeHighlights = {
  topPhoto: { id: string; caption: string; likes: number; by: string } | null;
  /** The guests (not the secretariat) who did the most of each. */
  mostComments: { name: string; count: number } | null;
  mostPhotos: { name: string; count: number } | null;
};

const KEEP_MS = 60_000;
let kept: { at: number; value: HomeHighlights } | null = null;

export async function homeHighlights(): Promise<HomeHighlights> {
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.value;
  const config = getEventConfig();
  const data = getData();
  const [photos, likes, names, board, attendees] = await Promise.all([
    config.features.photoWall ? data.photos.list('approved') : Promise.resolve([]),
    config.features.photoWall ? photoLikes(null) : Promise.resolve(null),
    config.features.photoWall ? posterNames() : Promise.resolve(new Map<string, string>()),
    loadScoreboard({ shared: true }),
    data.attendees.list(),
  ]);

  let topPhoto: HomeHighlights['topPhoto'] = null;
  for (const p of photos) {
    const n = likes?.counts.get(p.id) ?? 0;
    if (n > 0 && (!topPhoto || n > topPhoto.likes)) {
      topPhoto = { id: p.id, caption: p.caption, likes: n, by: names.get(p.deviceId) ?? '' };
    }
  }

  const secretariat = new Set(attendees.filter((a) => a.isSecretariat).map((a) => a.id));
  const most = (count: (id: string) => number) => {
    let best: { name: string; count: number } | null = null;
    for (const row of board.people) {
      if (secretariat.has(row.attendeeId)) continue;
      const n = count(row.attendeeId);
      if (n > 0 && (!best || n > best.count)) best = { name: row.name, count: n };
    }
    return best;
  };
  const counts = (id: string) => board.scores.get(id)?.counts;
  const value: HomeHighlights = {
    topPhoto,
    mostComments: most((id) => (counts(id)?.comment ?? 0) + (counts(id)?.photoComment ?? 0)),
    mostPhotos: most((id) => counts(id)?.photo ?? 0),
  };
  kept = { at: Date.now(), value };
  return value;
}
