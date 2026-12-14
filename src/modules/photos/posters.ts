import { getData } from '@/data';

import { PHOTO_KEYS, photoNamesShown } from './logic';

/**
 * Who shared each photo: the name of the person each phone is signed in as.
 * A phone that never signed in has no name, so its photos show none.
 * Two small queries for the whole event, so pages call it once.
 *
 * Empty while the names are switched off in Stage control (the default), so
 * the photos page, the photo viewer and the big screen show no names.
 * The secretariat's Photos page always shows them.
 */
export async function posterNames(): Promise<Map<string, string>> {
  const data = getData();
  if (!photoNamesShown(await data.settings.get(PHOTO_KEYS.names))) return new Map();
  const [links, attendees] = await Promise.all([data.players.links(), data.attendees.list()]);
  const names = new Map(attendees.map((a) => [a.id, a.name]));
  const byDevice = new Map<string, string>();
  for (const link of links) {
    const name = names.get(link.attendeeId);
    if (name) byDevice.set(link.deviceId, name);
  }
  return byDevice;
}
