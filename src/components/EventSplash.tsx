import { getEventConfig } from '@/lib/config';
import { markFor } from '@/lib/theme';
import { formatDateRange } from '@/lib/time';
import { Splash } from '@/components/Splash';
import { readSplashOn } from '@/modules/look/server';

/**
 * The opening splash with this event's words, unless the secretariat has
 * switched it off. `gate` is for the event code page, which shows at
 * whatever address was asked for and should always open with the splash.
 */
export async function EventSplash({ gate = false }: { gate?: boolean }) {
  const { event, branding } = getEventConfig();
  const mark = markFor(branding, 'dark');
  if (!mark || !(await readSplashOn())) return null;
  return (
    <Splash
      name={event.name}
      tagline={event.tagline}
      when={`${formatDateRange(event.startDate, event.endDate, event.timezone)} · ${event.venue}`}
      markSrc={mark}
      credit={branding.creditLine}
      gate={gate}
    />
  );
}
