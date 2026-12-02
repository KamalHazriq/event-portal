import { needsName } from '@/modules/identity/server';

/**
 * Whether this device still has to say who it is. Asked by attendee pages
 * when they open and whenever the installed app comes back to the screen,
 * so a phone that was signed out picks its name again straight away.
 */
export async function GET(): Promise<Response> {
  return Response.json({ ask: await needsName() }, { headers: { 'Cache-Control': 'no-store' } });
}
