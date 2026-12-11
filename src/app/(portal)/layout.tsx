import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EventEndedBanner } from '@/components/EventEndedBanner';
import { OfflineSupport } from '@/components/OfflineSupport';
import { NameGate } from '@/modules/identity/components/NameGate';
import { NetworkArt } from '@/components/NetworkArt';
import { RULED_CONTAINER, RuledFooter, RuledHeader } from '@/components/ruled/RuledChrome';
import { AnnouncementBanner } from '@/modules/announce/components/AnnouncementBanner';
import { getEventConfig } from '@/lib/config';
import { markFor } from '@/lib/theme';
import { readPortalTheme } from '@/lib/theme-server';
import { formatDateRange } from '@/lib/time';
import { Splash } from '@/components/Splash';
import { readSplashOn } from '@/modules/look/server';

/** The shell every attendee page sits in, the same in every style (src/lib/look.ts). */
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const config = getEventConfig();
  const { branding } = config;
  const theme = await readPortalTheme(branding);
  const { event } = config;
  const splashMark = markFor(branding, 'dark');
  const splash = splashMark && (await readSplashOn());

  return (
    // overflow-x: clip lets the home page's hero run edge to edge without
    // ever making the page scroll sideways.
    // pb-16: room at the foot on a phone for the bottom tab bar.
    <div className="isolate flex min-h-dvh w-full flex-col overflow-x-clip pb-16 lg:pb-0">
      {/* The moving network, faint behind the whole page, not only the headers. */}
      <div aria-hidden="true" className="page-network">
        <NetworkArt />
      </div>
      {splash ? (
        <Splash
          name={event.name}
          tagline={event.tagline}
          when={`${formatDateRange(event.startDate, event.endDate, event.timezone)} · ${event.venue}`}
          markSrc={splashMark}
          boot={[
            'connecting to the grid',
            `loading agenda: ${config.days.length} ${config.days.length === 1 ? 'day' : 'days'}`,
            `venue: ${event.city || event.venue}`,
            `${event.shortName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.start()`,
          ]}
        />
      ) : null}
      <OfflineSupport />
      <ConnectionBanner />
      <NameGate />
      <RuledHeader config={config} mark={markFor(branding, theme)} theme={theme} />
      <main
        id="main"
        // Reading pages keep a comfortable width; the home page opts out.
        className={`${RULED_CONTAINER} flex-1 pb-8 pt-8 lg:pt-12 [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-3xl`}
      >
        {/* Room below a banner: the home hero pulls up 2rem (3rem wide) under the header, so this adds that back plus a 1.5rem gap. */}
        <div className="portal-banners mb-14 w-full !max-w-none empty:hidden lg:mb-[4.5rem]">
          <EventEndedBanner />
          <AnnouncementBanner />
        </div>
        {children}
      </main>
      <RuledFooter config={config} />
    </div>
  );
}
