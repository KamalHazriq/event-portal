/**
 * Door gifts: the first time someone checks in at the registration desk, they spin for
 * one of a few gifts. The chance of each gift follows how many are left, so
 * the stock runs out evenly and never goes below zero.
 *
 * Kept in settings: one key for the gifts and stock, one key per person
 * for what they got. Pure functions only. See logic.test.ts.
 */

export const DOOR_GIFT_KEY = 'doorGift.config';
export const CLAIM_PREFIX = 'doorGift.claim.';

export type GiftItem = {
  id: string;
  name: string;
  /** How many there are in total. */
  stock: number;
  /** A picture: an uploaded photo, one in /public, or an https link. */
  image: string;
  /** A line under the name, such as "Rechargeable, four heads". */
  description?: string;
};

/** Uploaded gift photos are kept under this key plus the gift id. */
export const GIFT_IMAGE_PREFIX = 'doorGift.image.';
export const MAX_GIFT_DESCRIPTION = 120;
/** A shrunk JPEG as a data address: well under this. */
export const MAX_GIFT_IMAGE_CHARS = 900_000;

/** off: nobody spins. first-day: only on the first event day. on: any day (for testing). */
export type GiftMode = 'off' | 'first-day' | 'on';

export type DoorGiftConfig = {
  mode: GiftMode;
  /** The secretariat spin too. On by default: everyone gets a gift. */
  secretariat: boolean;
  items: GiftItem[];
};

export type GiftClaim = {
  item: string;
  at: string;
  /** "spin", or the desk that set it by hand. */
  by: string;
  collected: boolean;
  /** Someone not on the list: the name the desk typed, if any. */
  guest?: string;
};

/** Claims for people not on the list are kept under ids starting with this. */
export const GUEST_PREFIX = 'guest-';

export const DEFAULT_GIFTS: GiftItem[] = [
  { id: 'massager', name: 'Massager', stock: 30, image: '/door-gifts/massager.svg' },
  // The id stays "headphones": spins already recorded under it keep pointing at this gift.
  { id: 'headphones', name: 'Neck fan', stock: 30, image: '/door-gifts/neckfan.svg' },
  { id: 'pointer', name: 'Presentation pointer', stock: 30, image: '/door-gifts/pointer.svg' },
];

export const DEFAULT_DOOR_GIFT: DoorGiftConfig = {
  mode: 'first-day',
  secretariat: true,
  items: DEFAULT_GIFTS,
};

const MODES: readonly GiftMode[] = ['off', 'first-day', 'on'];

export function parseDoorGiftConfig(raw: string | null): DoorGiftConfig {
  if (!raw) return DEFAULT_DOOR_GIFT;
  try {
    const v = JSON.parse(raw) as Partial<DoorGiftConfig>;
    const items = Array.isArray(v.items)
      ? v.items
          .filter((i): i is GiftItem => typeof i?.id === 'string' && typeof i?.name === 'string')
          .map((i) => ({
            id: i.id,
            // The old thermal printer, then the headphones, are the neck fan now: same stock and spins.
            name:
              (i.id === 'printer' && i.name === 'Thermal printer') ||
              (i.id === 'headphones' && i.name === 'Headphones')
                ? 'Neck fan'
                : i.name,
            stock: Math.max(0, Math.floor(Number(i.stock) || 0)),
            image:
              typeof i.image === 'string'
                ? i.image === '/door-gifts/printer.svg' || i.image === '/door-gifts/headphones.svg'
                  ? '/door-gifts/neckfan.svg'
                  : i.image
                : '',
            ...(typeof i.description === 'string' && i.description
              ? { description: i.description.slice(0, MAX_GIFT_DESCRIPTION) }
              : {}),
          }))
      : DEFAULT_GIFTS;
    return {
      mode: MODES.includes(v.mode as GiftMode) ? (v.mode as GiftMode) : DEFAULT_DOOR_GIFT.mode,
      secretariat: v.secretariat !== false,
      items: items.length > 0 ? items : DEFAULT_GIFTS,
    };
  } catch {
    return DEFAULT_DOOR_GIFT;
  }
}

export function parseClaim(raw: string | null): GiftClaim | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<GiftClaim>;
    if (typeof v.item !== 'string') return null;
    return {
      item: v.item,
      at: String(v.at ?? ''),
      by: String(v.by ?? 'spin'),
      collected: v.collected === true,
      ...(typeof v.guest === 'string' ? { guest: v.guest } : {}),
    };
  } catch {
    return null;
  }
}

/** How many of each gift have gone. */
export function givenCounts(claims: Iterable<GiftClaim>): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of claims) out.set(c.item, (out.get(c.item) ?? 0) + 1);
  return out;
}

/**
 * When two server copies spin at the same moment, a gift can briefly be given
 * once more than its stock. The earliest claims keep it; this returns the
 * people whose claim came after the stock ran out, so they spin again.
 * Ordered by time, then by id, so every copy reaches the same answer.
 */
export function claimsOverStock(
  item: GiftItem,
  claims: Iterable<[attendeeId: string, claim: GiftClaim]>,
): string[] {
  const forItem = [...claims]
    .filter(([, c]) => c.item === item.id)
    .sort(([a, ca], [b, cb]) => ca.at.localeCompare(cb.at) || a.localeCompare(b));
  return forItem.slice(Math.max(0, item.stock)).map(([id]) => id);
}

export function remaining(items: GiftItem[], given: Map<string, number>): Map<string, number> {
  return new Map(items.map((i) => [i.id, Math.max(0, i.stock - (given.get(i.id) ?? 0))]));
}

/**
 * One gift, chosen with a chance in proportion to how many are left, so a
 * gift that is nearly gone comes up less and an empty one never does.
 * Null when everything has gone.
 */
export function pickGift(
  items: GiftItem[],
  given: Map<string, number>,
  random: () => number = Math.random,
): GiftItem | null {
  const left = remaining(items, given);
  const total = items.reduce((sum, i) => sum + (left.get(i.id) ?? 0), 0);
  if (total <= 0) return null;
  let roll = random() * total;
  for (const item of items) {
    roll -= left.get(item.id) ?? 0;
    if (roll < 0) return item;
  }
  return items.findLast((i) => (left.get(i.id) ?? 0) > 0) ?? null;
}

/** Whether people can spin today. */
export function spinOpen(mode: GiftMode, todayIsFirstDay: boolean): boolean {
  return mode === 'on' || (mode === 'first-day' && todayIsFirstDay);
}

/** A safe image address: one of ours, or https. */
export function safeImage(value: string): string {
  const v = value.trim();
  return /^\/[\w./-]+$/.test(v) ||
    /^\/api\/door-gift\/image\/[\w-]+\?v=\d+$/.test(v) ||
    /^https:\/\/[^\s"'<>]+$/.test(v)
    ? v
    : '';
}

/** An uploaded photo, shrunk on the device: a JPEG, PNG or WebP data address. */
export function giftImageData(value: unknown): string | null {
  const v = typeof value === 'string' ? value.trim() : '';
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) &&
    v.length <= MAX_GIFT_IMAGE_CHARS
    ? v
    : null;
}
