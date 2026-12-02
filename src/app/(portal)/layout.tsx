import Link from 'next/link';

import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EventEndedBanner } from '@/components/EventEndedBanner';
import { OfflineSupport } from '@/components/OfflineSupport';
import { NameGate } from '@/modules/identity/components/NameGate';
import { SiteHeader } from '@/components/SiteHeader';
import { RULED_CONTAINER, RuledFooter, RuledHeader } from '@/components/ruled/RuledChrome';
import { AnnouncementBanner } from '@/modules/announce/components/AnnouncementBanner';
import { LuckyWinBanner } from '@/modules/lucky-draw/components/LuckyWinBanner';
import { readStyle } from '@/modules/look/server';
import { usesRuledLayout } from '@/lib/look';
import { getEventConfig } from '@/lib/config';
import { resourceHasSomethingReady } from '@/lib/placeholder';
import { markFor, resolveTheme } from '@/lib/theme';

/** The shell every attendee page sits in. */
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const config = getEventConfig();
  const { branding } = config;
  const theme = resolveTheme(branding, 'portal');

  if (usesRuledLayout(await readStyle())) {
    return (
      // overflow-x: clip lets the home page's hero run edge to edge without
      // ever making the page scroll sideways.
      // pb-16: room at the foot on a phone for the bottom tab bar.
      <div className="flex min-h-dvh w-full flex-col overflow-x-clip pb-16 lg:pb-0">
        <OfflineSupport />
        <ConnectionBanner />
        <NameGate />
        <RuledHeader config={config} mark={markFor(branding, theme)} />
        <main
          id="main"
          // Reading pages keep a comfortable width; the home page opts out.
          className={`${RULED_CONTAINER} flex-1 pb-8 pt-8 lg:pt-12 [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-3xl`}
        >
          {/* Room below a banner: the home hero pulls up 2rem (3rem wide) under the header, so this adds that back plus a 1.5rem gap. */}
          <div className="mb-14 w-full !max-w-none empty:hidden lg:mb-[4.5rem]">
            <EventEndedBanner />
            <AnnouncementBanner />
            <LuckyWinBanner />
          </div>
          {children}
        </main>
        <RuledFooter config={config} />
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh w-full flex-col">
      <OfflineSupport />
      <ConnectionBanner />
      <NameGate />
      <SiteHeader
        event={config.event}
        features={config.features}
        mark={markFor(branding, theme)}
        hasResources={config.resources.some(resourceHasSomethingReady)}
      />

      <main
        id="main"
        // Pages keep a comfortable reading width; the home page and the guide
        // opt out to use a wide screen. See their root class names.
        className="mx-auto w-full max-w-[96rem] flex-1 px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-10 [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-3xl"
      >
        <EventEndedBanner />
        <AnnouncementBanner />
        <LuckyWinBanner />
        {children}
      </main>

      <footer className="border-t border-line text-sm text-ink-soft">
        <div className="mx-auto flex max-w-[96rem] flex-col gap-4 px-4 py-8 sm:px-6 md:flex-row md:items-start md:justify-between lg:px-10">
          {branding.organisationLogoPath ? (
            // On a white tile, since organiser logos are usually made for white.
            <div className="inline-flex self-start rounded-lg bg-white px-3 py-2 md:order-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={branding.organisationLogoPath}
                alt={branding.organisationName || 'Organiser logo'}
                className="h-8 w-auto"
              />
            </div>
          ) : null}
          <div>
            <p className="font-semibold text-ink">{config.event.name}</p>
            <p>
              {config.event.venue}
              {config.event.city ? `, ${config.event.city}` : ''}
            </p>
            {config.event.helpText ? <p className="mt-2">{config.event.helpText}</p> : null}
            {config.info ? (
              <p className="mt-2">
                <Link href="/info" className="text-primary">
                  {config.info.title}
                </Link>
              </p>
            ) : null}
            {branding.footerText ? <p className="mt-4 text-xs">{branding.footerText}</p> : null}
          </div>
        </div>
      </footer>
    </div>
  );
}
