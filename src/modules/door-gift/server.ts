import { randomInt } from 'node:crypto';

import type { Attendee } from '@/data/types';
import { getData } from '@/data';
import { getEventConfig } from '@/lib/config';
import { resolveEventNow } from '@/lib/time';

const DEFAULT_IMAGE = '/door-gifts/massager.svg';

import {
  CLAIM_PREFIX,
  DOOR_GIFT_KEY,
  givenCounts,
  claimsOverStock,
  parseClaim,
  parseDoorGiftConfig,
  safeImage,
  pickGift,
  spinOpen,
  type DoorGiftConfig,
  type GiftClaim,
  type GiftItem,
} from './logic';

export type DoorGiftState = {
  config: DoorGiftConfig;
  /** By attendee id. */
  claims: Map<string, GiftClaim>;
  open: boolean;
};

export async function loadDoorGifts(): Promise<DoorGiftState> {
  const event = getEventConfig();
  const all = await getData().settings.getAll();
  const config = parseDoorGiftConfig(all.find((s) => s.key === DOOR_GIFT_KEY)?.value ?? null);
  const claims = new Map<string, GiftClaim>();
  for (const s of all) {
    if (!s.key.startsWith(CLAIM_PREFIX)) continue;
    const claim = parseClaim(s.value);
    if (claim) claims.set(s.key.slice(CLAIM_PREFIX.length), claim);
  }
  const today = resolveEventNow({ timezone: event.event.timezone }).date;
  const firstDay = event.days[0]?.date === today;
  return { config, claims, open: event.features.doorGift && spinOpen(config.mode, firstDay) };
}

/** Whether this person spins (or has spun) for a gift at all. */
export function giftFor(person: Pick<Attendee, 'isSecretariat'>, state: DoorGiftState): boolean {
  return getEventConfig().features.doorGift && (!person.isSecretariat || state.config.secretariat);
}

export function itemById(state: DoorGiftState, id: string): GiftItem | undefined {
  return state.config.items.find((i) => i.id === id);
}

/** Every claim, read straight from the database rather than the shared few-second copy. */
async function freshClaims(): Promise<Map<string, GiftClaim>> {
  const claims = new Map<string, GiftClaim>();
  for (const row of await getData().settings.getAll({ prefix: CLAIM_PREFIX })) {
    const claim = parseClaim(row.value);
    if (claim) claims.set(row.key.slice(CLAIM_PREFIX.length), claim);
  }
  return claims;
}

// One spin at a time on this server. Across server copies, the database
// decides: a person's claim is written only if they have none (so nobody
// spins twice), and a gift given once more than its stock is taken back
// from whoever claimed it last, who spins again.
let queue: Promise<unknown> = Promise.resolve();

/**
 * Spins for this person, once. Returns what they got (the same thing again
 * if they already spun), or null when the spin is closed or all gone.
 */
export function claimDoorGift(
  person: Pick<Attendee, 'id' | 'isSecretariat'>,
  guest?: string,
): Promise<GiftItem | null> {
  const run = queue.then(async () => {
    const state = await loadDoorGifts();
    const key = `${CLAIM_PREFIX}${person.id}`;
    const data = getData();
    for (let attempt = 0; attempt < 3; attempt++) {
      const claims = await freshClaims();
      const had = claims.get(person.id);
      if (had) return itemById(state, had.item) ?? null;
      if (!state.open || !giftFor(person, state)) return null;
      const item = pickGift(
        state.config.items,
        givenCounts(claims.values()),
        () => randomInt(0, 2 ** 32) / 2 ** 32,
      );
      if (!item) return null;
      const claim: GiftClaim = {
        item: item.id,
        at: new Date().toISOString(),
        by: 'spin',
        collected: false,
        ...(guest !== undefined ? { guest } : {}),
      };
      // Someone else (another desk, another server copy) spun for them a
      // moment ago: the loop reads it back and returns that gift instead.
      if (!(await data.settings.claim(key, JSON.stringify(claim)))) continue;
      // Over the stock because of a spin at the same moment elsewhere?
      const over = claimsOverStock(item, (await freshClaims()).entries());
      if (!over.includes(person.id)) return item;
      await data.settings.remove(key);
    }
    return null;
  });
  queue = run.catch(() => undefined);
  return run;
}

/** Every spin forgotten, for rehearsals and Clear test data. Not an action: callers check the PIN. */
export async function removeAllClaims(): Promise<void> {
  const data = getData();
  // A fresh read, so a spin from another server copy a moment ago goes too.
  const all = await data.settings.getAll({ prefix: CLAIM_PREFIX });
  await Promise.all(all.map((s) => data.settings.remove(s.key)));
}

export type DeskGift =
  { state: 'spin'; items: GiftView[] } | { state: 'has'; item: GiftView; collected: boolean };

export type GiftView = { id: string; name: string; image: string; description: string };

const shown = (i: GiftItem) => ({
  id: i.id,
  name: i.name,
  image: safeImage(i.image) || DEFAULT_IMAGE,
  description: i.description ?? '',
});

/** For any screen that shows the gifts. */
export const giftView = shown;

/** What the desk should do about this person's door gift right after checking them in. */
export async function deskGift(person: Attendee): Promise<DeskGift | null> {
  if (!getEventConfig().features.doorGift) return null;
  const state = await loadDoorGifts();
  if (!giftFor(person, state)) return null;
  const claim = state.claims.get(person.id);
  const got = claim ? itemById(state, claim.item) : undefined;
  if (got) return { state: 'has', item: shown(got), collected: claim?.collected ?? false };
  if (!state.open) return null;
  return { state: 'spin', items: state.config.items.map(shown) };
}

/** The desk handed the gift over. */
export async function markCollected(person: Pick<Attendee, 'id'>): Promise<void> {
  const key = `${CLAIM_PREFIX}${person.id}`;
  const claim = parseClaim(await getData().settings.get(key));
  if (claim && !claim.collected) {
    await getData().settings.set(key, JSON.stringify({ ...claim, collected: true }));
  }
}
