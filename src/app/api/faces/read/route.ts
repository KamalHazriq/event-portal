/**
 * Reads a few wall photos not read for faces yet. The secretariat opening
 * the photo wall calls this now and then, so new and old photos get read without anyone
 * pressing a button. The work happens inside this request, while the
 * server is given processor time for it.
 */
import { getAdminSession } from '@/lib/admin-guard';
import { LIMITS, rateLimit } from '@/lib/rate-limit';
import { deviceIdOrNew } from '@/modules/backup/server';
import { readNewFaces } from '@/modules/faces/reader';
import { canSearchFaces } from '@/modules/faces/access';

export const maxDuration = 60;

export async function POST(): Promise<Response> {
  if (!(await canSearchFaces())) return Response.json({ ok: false }, { status: 404 });
  // The secretariat's Face search page asks again and again until every
  // photo is read, a few at a time so its bar keeps moving; a phone opening
  // the photo wall only now and then.
  const admin = await getAdminSession();
  const deviceId = admin ? null : await deviceIdOrNew();
  if (deviceId && !rateLimit(`face-read:${deviceId}`, LIMITS.faceRead).allowed) {
    return Response.json({ ok: false, state: 'slow-down' }, { status: 429 });
  }
  try {
    return Response.json({
      ok: true,
      ...(await readNewFaces({ max: admin ? 3 : 10, budgetMs: 20_000 })),
    });
  } catch (error) {
    console.error('Reading faces failed', error);
    return Response.json({ ok: false }, { status: 500 });
  }
}
