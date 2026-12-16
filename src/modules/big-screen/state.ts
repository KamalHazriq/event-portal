/**
 * A short fingerprint of everything Stage control can change on the big
 * screen: the view, the podium and numbers steps, the photo and comment
 * screen choices, the freeze. The projector asks for it every second and
 * redraws as soon as it changes, so a switch on stage shows within a second
 * instead of waiting for the next full refresh.
 *
 * Server only. One cached settings read, no other queries.
 */
import { getData } from '@/data';

const WATCHED = [
  'bigscreen.',
  'photos.',
  'comments.screen',
  'reactions.onScreen',
  'qa.screen',
  'points.',
];
// Big or busy values that do not change what is on screen by themselves.
const IGNORED = ['photos.frozenLikes', 'photos.preload', 'points.bonus'];

export async function screenStateVersion(): Promise<string> {
  const all = await getData().settings.getAll();
  const text = all
    .filter((s) => WATCHED.some((p) => s.key.startsWith(p)))
    .filter((s) => !IGNORED.some((p) => s.key.startsWith(p)))
    .map(
      (s) =>
        `${s.key}=${s.value.length > 200 ? `${s.value.length}:${s.value.slice(0, 64)}` : s.value}`,
    )
    .sort()
    .join('\n');
  // FNV-1a: short, and the same text always gives the same answer.
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}
