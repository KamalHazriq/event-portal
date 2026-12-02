import { portalPollsAvailable, readBackupMode } from '@/modules/backup/server';
import { pageNowParam } from '@/lib/test-clock-server';
import Link from 'next/link';

import type { EventConfig } from '@/lib/event-schema';
import { isPlaceholderUrl, resourceHasSomethingReady } from '@/lib/placeholder';
import { formatClock, formatShortDate, resolveEventNow } from '@/lib/time';
import { announcement } from '@/modules/look/announce';
import { buildAgenda, findNowAndNext } from '@/modules/schedule/logic';

import { BottomTabs, type TabItem } from '../BottomTabs';
import { SiteNav, type NavItem } from '../SiteNav';
import { buttonClass } from '@/components/ui/classes';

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
  return items;
}

/** The phone's bottom bar: the main pages, each with an icon. My points stands in for the leaderboard. */
export function portalTabItems(config: EventConfig): TabItem[] {
  const { features } = config;
  const items: TabItem[] = [{ href: '/', label: 'Home', icon: 'home' }];
  if (features.schedule) items.push({ href: '/agenda', label: 'Agenda', icon: 'calendar' });
  if (features.photoWall) items.push({ href: '/photos', label: 'Photos', icon: 'image' });
  if (features.resources && config.resources.some(resourceHasSomethingReady)) {
    items.push({ href: '/resources', label: 'Resources', icon: 'folder' });
  }
  if (features.leaderboard) items.push({ href: '/me', label: 'My points', icon: 'medal' });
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
 * The top of every attendee page in the Ruled style: one line of what
 * matters now, then the brand, menu and actions in a solid bar inset from
 * the page edges. On a phone the menu runs under the bar.
 */
export async function RuledHeader({ config, mark }: { config: EventConfig; mark: string | null }) {
  const now = resolveEventNow({
    timezone: config.event.timezone,
    overrideParam: await pageNowParam(null),
  });
  const line = announcement(findNowAndNext(buildAgenda(config), now), config.event, now.date, {
    clock: formatClock,
    shortDate: (d) => formatShortDate(d, config.event.timezone),
  });
  const items = portalNavItems(config);
  const slido = slidoLink(config);
  const portalPolls = config.features.polls && (await portalPollsAvailable().catch(() => false));

  return (
    <>
      <section aria-label="Today" className="border-b border-line text-sm">
        {/* At most two lines on a phone, with the link always showing, so large text
            never turns this strip into the whole first screen. */}
        <p
          className={`${RULED_CONTAINER} flex items-center justify-center gap-x-2 py-2.5 text-center text-ink`}
        >
          <span className="line-clamp-2 min-w-0 sm:line-clamp-none">
            <strong className="font-semibold">{line.strong}</strong> <span>{line.text}</span>
          </span>
          <Link
            href={line.link.href}
            className="shrink-0 whitespace-nowrap font-semibold text-accent underline decoration-1 underline-offset-[3px]"
          >
            {line.link.label}
          </Link>
        </p>
      </section>
      <header className="sticky top-0 z-40 bg-canvas pt-3">
        <div className={RULED_CONTAINER}>
          <div className="flex min-h-14 items-center gap-4 rounded-lg border border-line bg-surface py-2 pl-4 pr-2">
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
              {config.features.leaderboard ? (
                <Link
                  href="/me"
                  className={buttonClass('secondary', 'sm', 'hidden lg:inline-flex')}
                >
                  My points
                </Link>
              ) : null}
              {portalPolls ? (
                // Slido is down: the portal's own polls and questions stand in for it.
                <Link href="/poll" className={buttonClass('primary', 'sm')}>
                  Vote in the poll
                </Link>
              ) : slido ? (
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
        <div className="mt-3 border-b border-line lg:hidden" />
      </header>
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
  const dates = `${formatShortDate(event.startDate, event.timezone)} to ${formatShortDate(event.endDate, event.timezone)}`;
  const group = 'text-label font-semibold uppercase tracking-label-wide text-ink-soft';

  const takingPart = [
    ...(config.features.leaderboard ? [{ href: '/me', label: 'My points' }] : []),
    ...(config.features.photoWall ? [{ href: '/photos', label: 'Share a photo' }] : []),
  ];
  const help = [
    ...(config.info ? [{ href: '/info', label: config.info.title }] : []),
    { href: '/#faq', label: 'General Q&A' },
  ];

  return (
    // On a phone the footer is short: the bottom bar already has the main pages,
    // so the link columns show from tablet width up.
    <footer className="ruled-footer relative mt-12 overflow-hidden border-t border-line text-sm sm:mt-20">
      <div aria-hidden="true" className="ruled-footer-glow" />
      <div className={`${RULED_CONTAINER} relative py-8 sm:py-14`}>
        <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div>
            {branding.organisationLogoPath ? (
              // The organiser's credit, on phones too: the event logo is the app's own.
              <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="text-meta text-ink-soft">
                  Organised by
                  {branding.organiserName ? (
                    <>
                      {' '}
                      <span className="text-ink">{branding.organiserName}</span>
                    </>
                  ) : null}
                </span>
                <span className="inline-flex rounded-lg bg-white px-3 py-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={branding.organisationLogoPath}
                    // At the foot of the page: lazy.
                    loading="lazy"
                    decoding="async"
                    alt={branding.organisationName || 'Organiser logo'}
                    className="h-7 w-auto sm:h-8"
                  />
                </span>
              </div>
            ) : null}
            <p className="font-display text-2xl font-medium leading-tight text-ink">{event.name}</p>
            <p className="mt-2 text-ink-soft">
              {dates} · {event.venue}
              {event.city ? `, ${event.city}` : ''}
            </p>
            {slidoHref && slido?.eventCode ? (
              <a
                href={slidoHref}
                target="_blank"
                rel="noopener noreferrer"
                className="pressable footer-chip mt-5 inline-flex items-center gap-2 rounded-full border border-line px-3.5 py-1.5 text-ink no-underline"
              >
                <span className="text-ink-soft">Slido</span>
                <span className="font-semibold tabular-nums">{slido.eventCode}</span>
                <span aria-hidden="true">↗</span>
              </a>
            ) : null}
          </div>

          <p className="-mt-6 text-ink-soft sm:hidden">
            {event.helpText || 'The registration desk, any time.'}{' '}
            {config.info ? (
              <Link href="/info" className="footer-link">
                {config.info.title}
              </Link>
            ) : null}
          </p>
          <FooterColumn title="Event" className={group} links={portalNavItems(config)} />
          <FooterColumn title="Taking part" className={group} links={takingPart} />
          <div className="hidden sm:block">
            <FooterColumn title="Help" className={group} links={help} />
            <p className="mt-3 text-ink-soft">
              {event.helpText || 'The registration desk, any time.'}
            </p>
          </div>
        </div>
      </div>
      <div className="relative border-t border-line">
        <div
          className={`${RULED_CONTAINER} flex flex-col gap-2 py-5 text-xs text-ink-soft sm:flex-row sm:items-center sm:justify-between`}
        >
          <span>
            {branding.footerText || `© ${year} ${branding.organisationName || event.shortName}`}
          </span>
          <span>For summit participants only. Please keep the event code within the summit.</span>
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
            <Link href={item.href} className="footer-link">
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
