import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { Icon, type IconName } from '@/components/icons';
import { getEventConfig } from '@/lib/config';
import { looksUnconfirmed } from '@/lib/placeholder';
import { DressGallery } from '@/modules/info/DressGallery';
import { InfoCarousel } from '@/modules/info/InfoCarousel';
import { InfoTabs } from '@/modules/info/InfoTabs';
import { TilePhoto, VenuePhotos } from '@/modules/info/VenuePhotos';
import { infoActions, infoText, type InfoAction } from '@/modules/info/links';
import { PageHero } from '@/components/PageHero';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return { title: getEventConfig().info?.title ?? 'Venue Info' };
}

/** An icon for each kind of line, from its label. */
const ICONS: [RegExp, IconName][] = [
  [/toilet|restroom/i, 'toilet'],
  [/mosque|surau|prayer|masjid/i, 'moon'],
  [/floor plan|map/i, 'map'],
  [/fire|alarm|safety|emergency/i, 'shield'],
  [/clinic|hospital|first aid|pharmacy|medical/i, 'health'],
  [/daily check|attendance/i, 'check'],
  [/registration|check.?in desk/i, 'scan'],
  [/shuttle|bus|taxi|transport/i, 'car'],
  [/pool|swim/i, 'drop'],
  [/gym|fitness/i, 'bolt'],
  [/sauna|spa|wellness/i, 'heart'],
  [/rooftop|deck|hoverland/i, 'sun'],
  [/billiard|game/i, 'star'],
  [/shop|store|supermart|eleven|money/i, 'tag'],
  [/hotel|check in|check out/i, 'clock'],
  [/wi-?fi|internet/i, 'wifi'],
  [/teams/i, 'chat'],
  [/secretariat|contact|help|phone/i, 'phone'],
  [/parking/i, 'car'],
  [/tower|venue/i, 'building'],
  [/accommodation/i, 'building'],
  [/programme|support/i, 'phone'],
];
/** Contacts by what they help with, so each card looks different. */
const CONTACT_ICONS: [RegExp, IconName][] = [
  [/support|help/i, 'headset'],
  [/programme|program|agenda/i, 'calendar'],
  [/accommodation|room/i, 'bed'],
  [/hotel|front desk/i, 'building'],
];
const iconFor = (label: string, actions: InfoAction[], fallback: IconName = 'pin'): IconName =>
  // A number: the contact's own icon, else a phone, whatever the label says.
  actions.some((a) => a.kind === 'call')
    ? (CONTACT_ICONS.find(([re]) => re.test(label))?.[1] ?? 'phone')
    : (ICONS.find(([re]) => re.test(label))?.[1] ?? fallback);

/** Each section's badge: its own icon and colour. */
const SECTION_LOOK: Record<string, { icon: IconName; tone: string }> = {
  'getting-started': { icon: 'sparkle', tone: 'blue' },
  'getting-around': { icon: 'map', tone: 'teal' },
  'health-safety': { icon: 'health', tone: 'rose' },
  dining: { icon: 'food', tone: 'orange' },
  'dining-majestic': { icon: 'food', tone: 'orange' },
  'dining-delemen': { icon: 'food', tone: 'orange' },
  activities: { icon: 'star', tone: 'blue' },
  facilities: { icon: 'building', tone: 'violet' },
  shops: { icon: 'tag', tone: 'teal' },
  contact: { icon: 'phone', tone: 'gold' },
};

const ACTION_LOOK: Record<InfoAction['kind'], { label: string; icon: IconName }> = {
  call: { label: 'Call', icon: 'phone' },
  whatsapp: { label: 'WhatsApp', icon: 'chat' },
  maps: { label: 'Maps', icon: 'map' },
  teams: { label: 'Teams', icon: 'chat' },
  link: { label: 'Open', icon: 'external' },
};

/** A caption short enough for one line on a phone: "Formal full suit" to "Full suit", "Black F1 shirt" to "Black F1". */
function shortLook(look: string): string {
  const s = look
    .replace(/^formal\s+/i, '')
    .replace(/\s+shirt$/i, '')
    .trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : look;
}

/**
 * Venue info: the practical details from the event config, as icon tiles
 * with few words. Getting started opens with the dress code pictures. Only
 * what is settled shows: a line still marked "to confirm" is left out (the
 * secretariat home lists it), and a section with nothing settled too. Phone
 * numbers get Call and WhatsApp, places get Google Maps.
 */
export default function InfoPage() {
  const config = getEventConfig();
  const info = config.info;
  if (!info) notFound();

  const settled = info.sections
    .map((s) => ({ ...s, items: s.items.filter((i) => !looksUnconfirmed(i.text)) }))
    .filter((s) => s.items.length > 0);
  // Sections with a parent are rows of sliding cards inside that tab, not tabs of their own.
  const tabIds = new Set(settled.filter((s) => !s.parent).map((s) => s.id));
  const sections = settled.filter((s) => !s.parent || !tabIds.has(s.parent));
  const rowsOf = (id: string) => settled.filter((s) => s.parent === id && tabIds.has(id));
  // "Dress code: Formal full suit" on each day, with /branding/dress/<day id>.webp.
  const dress = config.days
    .map((d) => ({
      id: d.id,
      label: d.label,
      look: /^dress code:\s*(.+)$/i.exec(d.subtitle?.trim() ?? '')?.[1] ?? '',
    }))
    .filter((d) => d.look)
    .map((d) => ({ ...d, short: shortLook(d.look) }));
  // With women's pictures too (/branding/dress/<day id>-women.webp), a Men / Women switch.
  const women = info.dressWomen ?? false;
  const photos = info.photos ?? [];
  // The dress code opens Getting started; without that section, it leads the page.
  const dressInStart = sections.some((s) => s.id === 'getting-started');
  const dressBlock =
    dress.length > 0 ? (
      <div className="mb-4">
        <h3 className="mb-2 flex items-center gap-2 font-semibold text-ink">
          <Icon name="shirt" className="size-5 text-accent" />
          Dress code
        </h3>
        <DressGallery looks={dress} women={women} />
      </div>
    ) : null;

  return (
    <div className="space-y-10 lg:!max-w-6xl">
      <PageHero title={info.title} icon="map" />
      {photos.length > 0 ? (
        <section aria-labelledby="h-venue-photos" className="!mt-6">
          <h2 id="h-venue-photos" className="sr-only">
            The venue
          </h2>
          <VenuePhotos photos={photos} />
        </section>
      ) : null}

      {!dressInStart ? dressBlock : null}

      <InfoTabs
        tabs={sections.map((section) => {
          const look = SECTION_LOOK[section.id] ?? { icon: 'pin', tone: 'blue' };
          return {
            id: section.id,
            heading: section.heading,
            icon: look.icon,
            panel: (
              <section aria-labelledby={`h-${section.id}`}>
                <h2 id={`h-${section.id}`} className="sr-only">
                  {section.heading}
                </h2>
                {section.id === 'getting-started' ? dressBlock : null}
                {/* Short tiles in one grid, tiles with a photo in their own, so a
                    tall photo tile never stretches a short one beside it. One, two or four
                    tiles stay in two columns, so none is left alone on a row. */}
                {[section.items.filter((i) => !i.image), section.items.filter((i) => i.image)]
                  .filter((group) => group.length > 0)
                  .map((group, g) => (
                    <ul
                      key={g}
                      className={`mb-6 grid last:mb-0 ${section.id === 'contact' ? 'gap-2 sm:grid-cols-2' : `gap-3 sm:grid-cols-2 ${group.length <= 2 || group.length === 4 ? '' : 'lg:grid-cols-3'}`}`}
                    >
                      {group.map((item) => {
                        const actions = infoActions(item.label, item.text);
                        // Contacts: one slim row each, with round Call and WhatsApp buttons.
                        if (section.id === 'contact')
                          return (
                            <ContactRow
                              key={item.label}
                              label={item.label}
                              text={item.text}
                              icon={iconFor(item.label, actions, look.icon)}
                              tone={look.tone}
                              actions={actions}
                            />
                          );
                        return (
                          <li
                            key={item.label}
                            className={`info-tile tone-${look.tone} flex gap-3 rounded-2xl border border-line bg-surface p-3 sm:p-4`}
                          >
                            <span
                              aria-hidden="true"
                              className={`badge-${look.tone} grid size-9 shrink-0 place-items-center rounded-full sm:size-10`}
                            >
                              <Icon
                                name={iconFor(item.label, actions, look.icon)}
                                className="size-5"
                              />
                            </span>
                            <span className="flex min-w-0 grow flex-col">
                              <span className="block font-bold leading-snug text-ink">
                                {item.label}
                              </span>
                              <InfoLines text={infoText(item.text)} />
                              {item.image ? (
                                <TilePhoto src={item.image} title={item.label} />
                              ) : null}
                              {actions.length > 0 ? (
                                <span className="mt-auto flex flex-wrap gap-2 pt-2 sm:pt-3">
                                  {actions.map((a) => (
                                    <a
                                      key={a.kind}
                                      href={a.href}
                                      {...(a.kind === 'call'
                                        ? {}
                                        : { target: '_blank', rel: 'noopener noreferrer' })}
                                      className={`pressable inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold no-underline sm:min-h-10 sm:px-4 ${
                                        a.kind === 'whatsapp'
                                          ? 'bg-[#25D366] text-[#073b1f]'
                                          : 'bg-primary text-on-primary'
                                      }`}
                                    >
                                      <Icon name={ACTION_LOOK[a.kind].icon} className="size-4" />
                                      {a.label ?? ACTION_LOOK[a.kind].label}
                                    </a>
                                  ))}
                                </span>
                              ) : null}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ))}
                {rowsOf(section.id).map((row) => {
                  const rowLook = SECTION_LOOK[row.id] ?? look;
                  return (
                    <InfoCarousel
                      key={row.id}
                      heading={row.heading}
                      icon={rowLook.icon}
                      tone={rowLook.tone}
                      cards={row.items.map((item) => ({
                        label: item.label,
                        text: infoText(item.text),
                        image: item.image,
                        // Its own menu or page when it has one, else the section's link.
                        href:
                          infoActions(item.label, item.text).find((a) => a.kind === 'link')?.href ??
                          row.link,
                      }))}
                    />
                  );
                })}
              </section>
            ),
          };
        })}
      />
    </div>
  );
}

/**
 * A line's words, smaller than its title. Several parts, split by " | " in
 * the text, show as points.
 */
function InfoLines({ text }: { text: string }) {
  const lines = text
    .split(/\s*\|\s*|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length > 1)
    return (
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm leading-snug text-ink-soft marker:text-accent">
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    );
  return <span className="mt-0.5 block text-sm leading-snug text-ink-soft">{text}</span>;
}

/** One contact on one slim line: who, their number, and round buttons. */
function ContactRow({
  label,
  text,
  icon,
  tone,
  actions,
}: {
  label: string;
  text: string;
  icon: IconName;
  tone: string;
  actions: InfoAction[];
}) {
  const [who, number] = text.includes(' · ') ? text.split(' · ', 2) : ['', text];
  return (
    <li
      className={`info-tile tone-${tone} flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5`}
    >
      <span
        aria-hidden="true"
        className={`badge-${tone} grid size-9 shrink-0 place-items-center rounded-full`}
      >
        <Icon name={icon} className="size-[1.125rem]" />
      </span>
      <span className="min-w-0 grow leading-tight">
        <span className="block text-xs font-semibold text-ink-soft">{label}</span>
        <span className="block truncate text-[0.9375rem] font-semibold text-ink">
          {who ? `${who} · ` : ''}
          <span className="tabular-nums">{number}</span>
        </span>
      </span>
      {actions.map((a) => (
        <a
          key={a.kind}
          href={a.href}
          aria-label={`${ACTION_LOOK[a.kind].label} ${who || label}`}
          title={ACTION_LOOK[a.kind].label}
          {...(a.kind === 'call' ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
          className={`pressable grid size-10 shrink-0 place-items-center rounded-full no-underline ${
            a.kind === 'whatsapp' ? 'bg-[#25D366] text-[#073b1f]' : 'bg-primary text-on-primary'
          }`}
        >
          <Icon name={ACTION_LOOK[a.kind].icon} className="size-5" />
        </a>
      ))}
    </li>
  );
}
