/**
 * Pages that look the same for everyone, so a copy loaded ahead of time is
 * safe to show. Links to them prefetch the whole page when they come into
 * view, which makes the first tap open at once.
 *
 * Never add a personal page here (Home, Agenda with favourites, points,
 * leaderboard, My points): a prefetched copy is kept for a few minutes and
 * would show someone outdated points.
 */
export const SHARED_PAGES: readonly string[] = ['/info', '/speakers', '/resources'];

/** `true` for a link to a shared page, otherwise the default. */
export function prefetchFor(href: string): true | undefined {
  const path = href.split(/[?#]/)[0] ?? href;
  return SHARED_PAGES.includes(path) ? true : undefined;
}
