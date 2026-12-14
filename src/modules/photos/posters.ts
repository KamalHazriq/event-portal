import { getData } from '@/data';

/**
 * Who shared each photo: the name of the person each phone is signed in as.
 * A phone that never signed in has no name, so its photos show none.
 * Two small queries for the whole event, so pages call it once.
 */
export async function posterNames(): Promise<Map<string, string>> {
  const data = getData();
  const [links, attendees] = await Promise.all([data.players.links(), data.attendees.list()]);
  const names = new Map(attendees.map((a) => [a.id, a.name]));
  const byDevice = new Map<string, string>();
  for (const link of links) {
    const name = names.get(link.attendeeId);
    if (name) byDevice.set(link.deviceId, name);
  }
  return byDevice;
}
