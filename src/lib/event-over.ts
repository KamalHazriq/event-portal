import { getEventConfig } from './config';
import { resolveEventNow } from './time';

/**
 * True from the day after the last event day. The last evening still counts
 * as the event, so nothing moves on the secretariat pages while they are in use.
 */
export function eventIsOver(): boolean {
  const config = getEventConfig();
  const last = config.days
    .map((d) => d.date)
    .sort()
    .at(-1);
  if (!last) return false;
  return resolveEventNow({ timezone: config.event.timezone }).date > last;
}
