import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { Icon, type IconName } from '@/components/icons';
import { getEventConfig } from '@/lib/config';
import { looksUnconfirmed } from '@/lib/placeholder';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return { title: getEventConfig().info?.title ?? 'Venue info' };
}

/** An icon for each kind of line, from its label. */
const ICONS: [RegExp, IconName][] = [
  [/mosque|surau|prayer/i, 'moon'],
  [/floor plan|map/i, 'building'],
  [/safety|emergency|fire/i, 'shield'],
  [/registration|check.?in desk/i, 'scan'],
  [/hotel|check in|check out/i, 'clock'],
  [/wi-?fi|internet/i, 'live'],
  [/help/i, 'megaphone'],
  [/parking|transport|venue/i, 'pin'],
];
const iconFor = (label: string): IconName => ICONS.find(([re]) => re.test(label))?.[1] ?? 'pin';

/**
 * Venue info: the practical details from the event config, as icon tiles,
 * then the dress code with a picture for each day. Only what is settled
 * shows: a line still marked "to confirm" is left out (the secretariat home
 * lists it), and a section with nothing settled is left out too.
 */
export default function InfoPage() {
  const config = getEventConfig();
  const info = config.info;
  if (!info) notFound();

  const sections = info.sections
    .map((s) => ({ ...s, items: s.items.filter((i) => !looksUnconfirmed(i.text)) }))
    .filter((s) => s.items.length > 0);
  // "Dress code: Formal full suit" on each day, with /branding/dress/<day id>.webp.
  const dress = config.days
    .map((d) => ({
      id: d.id,
      label: d.label,
      look: /^dress code:\s*(.+)$/i.exec(d.subtitle?.trim() ?? '')?.[1] ?? '',
    }))
    .filter((d) => d.look);

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold text-ink">{info.title}</h1>

      {sections.map((section) => (
        <section key={section.id} aria-labelledby={`info-${section.id}`}>
          <h2
            id={`info-${section.id}`}
            className="mb-3 text-sm font-bold uppercase tracking-label text-ink-soft"
          >
            {section.heading}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {section.items.map((item) => (
              <li
                key={item.label}
                className={`flex gap-3 rounded-2xl border bg-surface p-4 ${
                  // Around the venue matters most on the day: an accent edge, not a heavy box.
                  section.id === 'around' ? 'border-line border-l-4 border-l-accent' : 'border-line'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-accent/15 text-accent"
                >
                  <Icon name={iconFor(item.label)} className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink-soft">{item.label}</span>
                  <span className="mt-0.5 block font-semibold leading-snug text-ink">
                    {item.text}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {dress.length > 0 ? (
        <section aria-labelledby="info-dress">
          <h2
            id="info-dress"
            className="mb-3 text-sm font-bold uppercase tracking-label text-ink-soft"
          >
            Dress code
          </h2>
          <ul className="grid grid-cols-3 gap-3">
            {dress.map((d) => (
              <li key={d.id} className="overflow-hidden rounded-2xl border border-line bg-surface">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/branding/dress/${d.id}.webp`}
                  alt={`${d.label}: ${d.look}`}
                  loading="lazy"
                  decoding="async"
                  className="aspect-[3/4] w-full object-cover object-top"
                />
                <p className="p-2.5 text-center">
                  <span className="block text-xs font-semibold text-ink-soft">{d.label}</span>
                  <span className="block text-sm font-bold leading-tight text-ink">{d.look}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
