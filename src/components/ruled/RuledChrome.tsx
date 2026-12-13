import { readBackupMode } from '@/modules/backup/server';
import Link from 'next/link';

import type { EventConfig } from '@/lib/event-schema';
import { isPlaceholderUrl, resourceHasSomethingReady } from '@/lib/placeholder';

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
  const copyright =
    branding.footerText || `© ${year} ${branding.organisationName || event.shortName}`;
  // Leave the credit out when it only names the team already in the copyright
  // ("Designed and developed by X" after "© 2026 X"), so the line stays short.
  // The splash still shows the full credit.
  const creditTeam =
    branding.creditLine
      .split(/\sby\s/i)
      .pop()
      ?.trim() ?? '';
  const credit = creditTeam && copyright.includes(creditTeam) ? '' : branding.creditLine;
  // "D&I Power Summit 2027": the division's short name before the event name.
  const division = config.departments.find((d) => d.division)?.short;
  const footerTitle = division ? `${division} ${event.name}` : event.name;

  return (
    // The pages themselves are in the header and bottom tabs.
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
      {/* Two columns, like a conference site footer: the event and help on
          the left, the copyright and the event code reminder on the right.
          Stacked on a phone. */}
      <div
        className={`${RULED_CONTAINER} relative grid gap-5 py-6 text-sm text-ink-soft sm:grid-cols-2 sm:gap-8`}
      >
        <div className="space-y-1.5">
          <p className="font-bold text-ink">{footerTitle}</p>
          <p>{event.helpText || 'Need help? Ask at the registration desk.'}</p>
          {/* A plain link, so the hash always reaches Venue info and opens its Contact tab. */}
          <a href="/info#info-contact" className="footer-link inline-block py-1">
            Contact Us
          </a>
          {slidoHref && slido?.eventCode ? (
            <a
              href={slidoHref}
              target="_blank"
              rel="noopener noreferrer"
              className="pressable footer-chip mt-1 inline-flex w-fit items-center gap-2 rounded-full border border-white/25 px-3 py-1 text-xs text-ink no-underline"
            >
              <span className="text-ink-soft">Slido</span>
              <span className="font-semibold tabular-nums">{slido.eventCode}</span>
              <span aria-hidden="true">↗</span>
            </a>
          ) : null}
        </div>
        <div className="space-y-1.5 sm:text-right">
          <p className="text-ink">
            {copyright}
            {credit ? ` · ${credit}` : ''}
          </p>
          <p>Please keep the event code within the summit.</p>
        </div>
      </div>
    </footer>
  );
}
