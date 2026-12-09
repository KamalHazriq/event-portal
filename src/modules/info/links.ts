/**
 * The buttons a Venue info line earns from what it says: a phone number gets
 * Call and WhatsApp, a place gets Google Maps, a link gets Open.
 */
export type InfoAction = {
  kind: 'call' | 'whatsapp' | 'maps' | 'teams' | 'link';
  href: string;
  /** The button's words when the line names them: "Menu: https://…" gives Menu. */
  label?: string;
};

/** A word just before a link that names its button. */
const LINK_WORD = /\b(Menu|Book|Details|Tickets)\s*:?\s*(?=https?:\/\/)/i;

const PHONE = /(\+?\d[\d\s-]{7,14}\d)/;
const URL_RE = /(https?:\/\/\S+)/;
/** Lines that name a place worth a map: outside the hotel. The hall and the car park are inside it. */
const PLACE = /hotel name|mosque|masjid|surau|clinic|hospital|pharmacy/i;

/** "014-216 6649" to "60142166649", the form wa.me and tel: want for Malaysia. */
export function phoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('60')) return digits;
  if (digits.startsWith('0')) return `6${digits}`;
  return digits;
}

export function infoActions(label: string, text: string): InfoAction[] {
  const actions: InfoAction[] = [];
  const url = URL_RE.exec(text)?.[1];
  if (url) {
    const word = LINK_WORD.exec(text)?.[1];
    actions.push({
      kind: /teams\.(microsoft|live)\.com/i.test(url) ? 'teams' : 'link',
      href: url,
      ...(word ? { label: word[0]!.toUpperCase() + word.slice(1).toLowerCase() } : {}),
    });
    return actions;
  }
  // Emergency (999): Call only.
  if (/(^|\D)999($|\D)/.test(text) && !PHONE.test(text)) {
    actions.push({ kind: 'call', href: 'tel:999' });
    return actions;
  }
  const phone = PHONE.exec(text)?.[1];
  if (phone) {
    const digits = phoneDigits(phone);
    actions.push({ kind: 'call', href: `tel:+${digits}` });
    // WhatsApp only for a mobile (601...): a hotel landline cannot take one.
    if (/^601/.test(digits)) actions.push({ kind: 'whatsapp', href: `https://wa.me/${digits}` });
    return actions;
  }
  if (PLACE.test(label)) {
    actions.push({
      kind: 'maps',
      href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}`,
    });
  }
  return actions;
}

/** The words to show: the link itself is left to its button. */
export function infoText(text: string): string {
  return (
    text
      .replace(LINK_WORD, '')
      .replace(URL_RE, '')
      .replace(/[\s.·,:]+$/, '')
      .trim() || text
  );
}
