/**
 * The photo cards on the wall as people see them: only the shown day, in the
 * chosen sort. The sort moves cards with CSS order, so the page's own order
 * is not enough; the open photo and the comments use this to step through.
 */
export function cardsInView(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('li[data-photo-card]')]
    .map((card, index) => ({ card, index, order: Number(card.style.order || 0) }))
    .filter(({ card }) => card.getClientRects().length > 0)
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map(({ card }) => card);
}

export const SORTS = [
  ['recent', 'Newest'],
  ['oldest', 'Oldest'],
  ['liked', 'Most liked'],
  ['least-liked', 'Fewest likes'],
  ['comments', 'Most comments'],
  ['least-comments', 'Fewest comments'],
] as const;

export type WallSort = (typeof SORTS)[number][0];

export function isWallSort(value: string): value is WallSort {
  return SORTS.some(([key]) => key === value);
}

/** Puts the cards in this order with CSS order; "recent" is the page's own order. */
export function applySort(root: HTMLElement, sort: WallSort): void {
  const cards = [...root.querySelectorAll<HTMLElement>('li[data-photo-card]')];
  if (sort === 'recent') {
    for (const card of cards) card.style.order = '';
    return;
  }
  const num = (card: HTMLElement, key: string) => Number(card.dataset[key] ?? 0);
  const by: Record<Exclude<WallSort, 'recent'>, (a: HTMLElement, b: HTMLElement) => number> = {
    oldest: (a, b) => num(a, 'time') - num(b, 'time'),
    liked: (a, b) => num(b, 'likes') - num(a, 'likes') || num(b, 'time') - num(a, 'time'),
    'least-liked': (a, b) => num(a, 'likes') - num(b, 'likes') || num(b, 'time') - num(a, 'time'),
    comments: (a, b) => num(b, 'comments') - num(a, 'comments') || num(b, 'time') - num(a, 'time'),
    'least-comments': (a, b) =>
      num(a, 'comments') - num(b, 'comments') || num(b, 'time') - num(a, 'time'),
  };
  [...cards].sort(by[sort]).forEach((card, i) => {
    card.style.order = String(i + 1);
  });
}
