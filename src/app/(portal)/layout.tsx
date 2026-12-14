import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EventEndedBanner } from '@/components/EventEndedBanner';
import { OfflineSupport } from '@/components/OfflineSupport';
import { NotOnHome } from '@/components/NotOnHome';
import { AlertsPrompt } from '@/modules/announce/components/AlertsPrompt';
import { NameGate } from '@/modules/identity/components/NameGate';
import { RULED_CONTAINER, RuledFooter, RuledHeader } from '@/components/ruled/RuledChrome';
import { AnnouncementBanner } from '@/modules/announce/components/AnnouncementBanner';
import { getEventConfig } from '@/lib/config';
import { markFor } from '@/lib/theme';
import { readPortalTheme } from '@/lib/theme-server';
import { EventSplash } from '@/components/EventSplash';
import { TEXT_SIZES } from '@/lib/look';
import { readTextSize } from '@/modules/look/server';

/** The shell every attendee page sits in, the same in every style (src/lib/look.ts). */
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const config = getEventConfig();
  const { branding } = config;
  const [theme, textSize] = await Promise.all([readPortalTheme(branding), readTextSize()]);
  const textPercent = TEXT_SIZES[textSize].percent;

  return (
    // overflow-x: clip lets the home page's hero run edge to edge without
    // ever making the page scroll sideways.
    // pb-16: room at the foot on a phone for the bottom tab bar.
    <div className="isolate flex min-h-svh w-full flex-col overflow-x-clip pb-16 lg:pb-0">
      {/* The secretariat's text size: every rem on the page follows it. */}
      {textPercent === 100 ? null : <style>{`html{font-size:${textPercent}%}`}</style>}
      <EventSplash />
      <OfflineSupport />
      <ConnectionBanner />
      <NameGate />
      <AlertsPrompt />
      <RuledHeader config={config} mark={markFor(branding, theme)} theme={theme} />
      <main
        id="main"
        // Reading pages keep a comfortable width; the home page opts out.
        className={`${RULED_CONTAINER} flex-1 pb-8 pt-8 lg:pt-12 [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-3xl`}
      >
        {/* Room below a banner: the home hero pulls up 2rem (3rem wide) under the header, so this adds that back plus a 1.5rem gap. */}
        <div className="portal-banners mb-14 w-full !max-w-none empty:hidden lg:mb-[4.5rem]">
          <EventEndedBanner />
          {/* Home shows it as a slim bar under its hero instead. */}
          <NotOnHome>
            <AnnouncementBanner />
          </NotOnHome>
        </div>
        {children}
      </main>
      <RuledFooter config={config} />
    </div>
  );
}
