/**
 * Reads a few wall photos not read for faces yet, inside this request,
 * while the server is given processor time for it. Two callers:
 * the photo wall, when the secretariat opens it, asks now and then and shows
 * nothing; the Face search page (`?watch=1`) asks again and again until
 * every photo is read, and gets a line of JSON after each photo for its bar.
 */
import { getAdminSession } from '@/lib/admin-guard';
import { LIMITS, rateLimit } from '@/lib/rate-limit';
import { deviceIdOrNew } from '@/modules/backup/server';
import { canSearchFaces } from '@/modules/faces/access';
import { faceModelReady, readNewFaces } from '@/modules/faces/reader';

export const maxDuration = 60;

export async function POST(request: Request): Promise<Response> {
  if (!(await canSearchFaces())) return Response.json({ ok: false }, { status: 404 });
  const admin = await getAdminSession();
  const deviceId = admin ? null : await deviceIdOrNew();
  if (deviceId && !rateLimit(`face-read:${deviceId}`, LIMITS.faceRead).allowed) {
    return Response.json({ ok: false, state: 'slow-down' }, { status: 429 });
  }
  if (!faceModelReady()) return Response.json({ ok: false, state: 'not-ready' }, { status: 503 });
  if (admin && new URL(request.url).searchParams.has('watch')) return watched();
  try {
    return Response.json({ ok: true, ...(await readNewFaces()) });
  } catch (error) {
    console.error('Reading faces failed', error);
    return Response.json({ ok: false }, { status: 500 });
  }
}

/** One batch, with a line after each photo. Closing the page stops it. */
function watched(): Response {
  const left = new AbortController();
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (line: object) => {
        if (!left.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      };
      try {
        const result = await readNewFaces({ max: 20, onStep: send, signal: left.signal });
        send({ step: 'done', ok: true, ...result });
      } catch (error) {
        console.error('Reading faces failed', error);
        send({ step: 'done', ok: false });
      }
      if (!left.signal.aborted) controller.close();
    },
    cancel() {
      left.abort();
    },
  });
  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      // no-transform: compressing would hold the lines back.
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
