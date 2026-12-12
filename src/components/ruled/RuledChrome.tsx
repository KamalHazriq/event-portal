import { readBackupMode } from '@/modules/backup/server';
import Link from 'next/link';

import { prefetchFor } from '@/lib/prefetch';

import type { EventConfig } from '@/lib/event-schema';
import { isPlaceholderUrl, resourceHasSomethingReady } from '@/lib/placeholder';
import { formatDateRange } from '@/lib/time';

import { BottomTabs, type TabItem } from '../BottomTabs';
import { SiteNav, type NavItem } from '../SiteNav';
import { buttonClass } from '@/components/ui/classes';
import { ThemeSwitch } from '@/components/ThemeSwitch';
import type { ThemeName } from '@/lib/theme';

/** The page's container in the Ruled style: 1200 px of content, 24 px margins. */
export const RULED_CONTAINER = 'mx-auto w-full max-w-[1248px] px-6';

export function portalNavItems(config: EventConfig): NavItem[] {
  const { features } = config;
  const items: NavItem[] = [{ href: '/', label: 'Home' }];
  if (features.schedule) items.push({ href: '/agenda', label: 'Agenda' });
  if (features.resources && config.resources.some(resourceHasSomethingReady)) {
    items.push({ href: '/resources', label: 'Resources' });
  }
  if (features.photoWall) items.push({ href: '/photos', label: 'Photos' });
  if (features.leaderboard) items.push({ href: '/leaderboard', label: 'Leaderboard' });
  if (config.info) items.push({ href: '/info', label: 'Venue Info' });
  return items;
}

/** The phone's bottom bar: the main pages, each with an icon. My points opens from the leaderboard. */
export function portalTabItems(config: EventConfig): TabItem[] {
  const { features } = config;
  const items: TabItem[] = [{ href: '/', label: 'Home', icon: 'home' }];
  if (features.schedule) items.push({ href: '/agenda', label: 'Agenda', icon: 'calendar' });
  // Venue Info has its own tab on phones too, not only the card on Home.
  if (config.info) items.push({ href: '/info', label: 'Venue', icon: 'map' });
  if (features.photoWall) items.push({ href: '/photos', label: 'Photos', icon: 'image' });
  if (features.resources && config.resources.some(resourceHasSomethingReady)) {
    items.push({ href: '/resources', label: 'Resources', icon: 'folder' });
  }
  if (features.leaderboard) {
    // "Points" when five tabs share a small phone, so the label is not cut.
    items.push({
      href: '/leaderboard',
      label: items.length >= 4 ? 'Points' : 'Leaderboard',
      icon: 'crown',
    });
  }
  return items;
}

/** The Slido link, when a real one is set. */
export function slidoLink(config: EventConfig): string | null {
  const slido = config.integrations.slido;
  return slido?.enabled && slido.eventUrl && !isPlaceholderUrl(slido.eventUrl)
    ? slido.eventUrl
    : null;
}

/**
 * The top of every attendee page: the brand, menu and actions in a solid bar
 * floating inset from the page edges (laptops). Phones have the bottom tabs.
 */
export async function RuledHeader({
  config,
  mark,
  theme,
}: {
  config: EventConfig;
  mark: string | null;
  theme: ThemeName;
}) {
  const items = portalNavItems(config);
  // While the portal takes the questions and polls, Slido is not offered.
  const onPortal = await readBackupMode().catch(() => false);
  const slido = onPortal ? null : slidoLink(config);

  return (
    <>
      {/* Laptops only: on a phone the bottom tabs carry the pages, and an open
          poll is the first tile on Home. */}
      {/* The bar floats: no band behind it, so on Home the blue hero runs up
          under it, and elsewhere the page shows round it. */}
      <header className="header-float sticky top-0 z-40 hidden h-[var(--float-header-h)] pt-4 lg:block">
        <div className={RULED_CONTAINER}>
          <div className="float-bar flex h-16 items-center gap-4 rounded-2xl border border-line bg-surface pl-4 pr-2.5">
            {/* On a phone the logo mark stands alone, so the name is never cut to
                "Power Sum…" beside the button. Screen readers still hear the name. */}
            <Link href="/" className="flex min-h-11 min-w-11 items-center gap-2.5 no-underline">
              {mark ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mark} alt="" className="h-7 w-auto shrink-0" />
              ) : null}
              <span
                className={`${mark ? 'sr-only sm:not-sr-only' : ''} truncate font-display text-lg font-semibold tracking-tight text-ink`}
              >
                {config.event.shortName}
              </span>
            </Link>
            <div className="hidden min-w-0 flex-1 lg:block">
              <SiteNav items={items} />
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <ThemeSwitch theme={theme} />
              {/* My points is on the Leaderboard page. */}
              {slido ? (
                <a
                  href={slido}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass('primary', 'sm')}
                >
                  Join Slido
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </header>
      {/* Phones have no header bar: light or dark floats at the top right. */}
      <ThemeSwitch theme={theme} floating className="lg:hidden" />
      <BottomTabs items={portalTabItems(config)} />
    </>
  );
}

/** The foot of every attendee page in the Ruled style. */
export async function RuledFooter({ config }: { config: EventConfig }) {
  const { event, branding } = config;
  const slido = config.integrations.slido;
  // While the portal takes the questions and polls, Slido is not offered.
  const onPortal = await readBackupMode().catch(() => false);
  const slidoHref = onPortal ? null : slidoLink(config);
  const year = event.endDate.slice(0, 4);
  // Short, with the year: "14–16 December 2026".
  const dates = formatDateRange(event.startDate, event.endDate, event.timezone);
  const group = 'text-label font-semibold uppercase tracking-label-wide text-ink-soft';

  const takingPart = [
    ...(config.features.leaderboard ? [{ href: '/me', label: 'My Points' }] : []),
    ...(config.features.photoWall ? [{ href: '/photos', label: 'Share a Photo' }] : []),
  ];
  const help = [{ href: '/info#info-contact', label: 'Contact Us' }];

  return (
    // On a phone the footer is short: the bottom bar already has the main pages,
    // so the link columns show from tablet width up.
    // Blue, like the hero, in either theme: the dark colours inside.
    <footer
      data-theme="dark"
      className="ruled-footer relative mt-6 overflow-hidden text-sm text-ink sm:mt-10"
      style={{
        backgroundColor: branding.brand.navy,
        backgroundImage: `radial-gradient(70% 90% at 100% 0%, color-mix(in srgb, ${branding.brand.primary} 55%, transparent) 0%, transparent 65%)`,
      }}
    >
      <div aria-hidden="true" className="ruled-footer-glow" />
      <div className={`${RULED_CONTAINER} relative pb-4 pt-8 sm:pb-6 sm:pt-10`}>
        <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div>
            {/* The event's own logo, then the organiser's, side by side. */}
            <div className="mb-5 flex flex-wrap items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={branding.logoDarkPath ?? branding.logoPath}
                // At the foot of the page: lazy.
                loading="lazy"
                decoding="async"
                alt={event.shortName}
                className="h-9 w-auto sm:h-10"
              />
              {branding.organisationLogoPath ? (
                // The organiser's logo, on phones too; the copyright line names the team.
                <span className="inline-flex rounded-lg bg-white px-3 py-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={branding.organisationLogoPath}
                    loading="lazy"
                    decoding="async"
                    alt={branding.organisationName || 'Organiser logo'}
                    className="h-7 w-auto sm:h-8"
                  />
                </span>
              ) : null}
            </div>
            <p className="font-display text-2xl font-bold leading-tight text-ink">{event.name}</p>
            <p className="mt-2 text-ink-soft">{dates}</p>
            {event.venue ? (
              <p className="text-ink-soft">
                {event.venue}
                {event.city ? `, ${event.city}` : ''}
              </p>
            ) : null}
            {slidoHref && slido?.eventCode ? (
              <a
                href={slidoHref}
                target="_blank"
                rel="noopener noreferrer"
                className="pressable footer-chip mt-5 inline-flex items-center gap-2 rounded-full border border-white/25 px-3.5 py-1.5 text-ink no-underline"
              >
                <span className="text-ink-soft">Slido</span>
                <span className="font-semibold tabular-nums">{slido.eventCode}</span>
                <span aria-hidden="true">↗</span>
              </a>
            ) : null}
          </div>

          <p className="-mt-6 text-ink-soft sm:hidden">
            {event.helpText || 'The registration desk, any time.'}
          </p>
          <FooterColumn title="Event" className={group} links={portalNavItems(config)} />
          <FooterColumn title="Taking Part" className={group} links={takingPart} />
          <div className="hidden sm:block">
            <FooterColumn title="Help" className={group} links={help} />
            <p className="mt-3 text-ink-soft">
              {event.helpText || 'The registration desk, any time.'}
            </p>
          </div>
        </div>
      </div>
      <div className="relative border-t border-white/15">
        <div
          className={`${RULED_CONTAINER} flex flex-col gap-2 py-5 text-xs text-ink-soft sm:flex-row sm:items-end sm:justify-between`}
        >
          {/* The note first, then the copyright under it. */}
          <span className="flex flex-col gap-2">
            <span>
              For summit participants only.
              <br />
              Please keep the event code within the summit.
            </span>
            <span>
              {branding.footerText || `© ${year} ${branding.organisationName || event.shortName}`}
            </span>
          </span>
          <a href="#top" className="footer-link self-start sm:self-auto">
            Back to top <span aria-hidden="true">↑</span>
          </a>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({
  title,
  className,
  links,
}: {
  title: string;
  className: string;
  links: { href: string; label: string }[];
}) {
  if (links.length === 0) return null;
  return (
    <nav aria-label={title} className="hidden sm:block">
      <p className={className}>{title}</p>
      <ul className="mt-4 space-y-2.5">
        {links.map((item) => (
          <li key={item.href}>
            <Link href={item.href} prefetch={prefetchFor(item.href)} className="footer-link">
              {item.label}
              <span aria-hidden="true" className="footer-arrow">
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
