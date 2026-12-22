/**
 * "Find photos of me": the phone sends a selfie (a JPEG); the server reads
 * the face in memory and answers with the photos that have it. The selfie
 * and its face are never stored. The answer comes as lines of JSON: where
 * the search has got to, for the progress bar, then the result. For the secretariat only, see canSearchFaces.
 *
 * A JSON body with ready-made face numbers ({ descriptor }) also works; the
 * end-to-end tests use it, since they have no real faces.
 */
import { getData } from '@/data';
import { LIMITS, rateLimit } from '@/lib/rate-limit';
import { deviceIdOrNew } from '@/modules/backup/server';
import { isDescriptor, matchPhotos, type Descriptor } from '@/modules/faces/logic';
import { LaneFull, LaneLeft } from '@/modules/faces/lane';
import { faceModelReady, readSelfie } from '@/modules/faces/reader';
import { canSearchFaces } from '@/modules/faces/access';
import { loadFaceIndex } from '@/modules/faces/server';

export const maxDuration = 60;

/** A phone selfie, made smaller on the phone first, is well under this. */
const MAX_SELFIE_BYTES = 8 * 1024 * 1024;
import { posterNames } from '@/modules/photos/posters';

export async function POST(request: Request): Promise<Response> {
  if (!(await canSearchFaces())) return Response.json({ ok: false }, { status: 404 });

  const deviceId = await deviceIdOrNew();
  if (!rateLimit(`face-search:${deviceId}`, LIMITS.faceSearch).allowed) {
    return Response.json({ ok: false, state: 'slow-down' }, { status: 429 });
  }

  if ((request.headers.get('content-type') ?? '').includes('application/json')) {
    const body = (await request.json().catch(() => null)) as { descriptor?: unknown } | null;
    if (!isDescriptor(body?.descriptor)) return Response.json({ ok: false }, { status: 400 });
    return Response.json(await photosWith(body.descriptor));
  }

  if (!faceModelReady()) return Response.json({ ok: false, state: 'not-ready' }, { status: 503 });
  const form = await request.formData().catch(() => null);
  const file = form?.get('selfie');
  if (!(file instanceof Blob) || file.size === 0 || file.size > MAX_SELFIE_BYTES) {
    return Response.json({ ok: false, state: 'bad-picture' }, { status: 400 });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());

  const left = new AbortController();
  request.signal.addEventListener('abort', () => left.abort(), { once: true });
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (line: object) => {
        if (!left.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      };
      try {
        const read = await readSelfie(bytes, send, left.signal);
        if (read.ok) {
          send({ step: 'compare' });
          send({ step: 'done', ...(await photosWith(read.face)) });
        } else {
          send({ step: 'done', ok: false, state: read.why });
        }
      } catch (error) {
        if (error instanceof LaneFull) send({ step: 'done', ok: false, state: 'busy' });
        else if (!(error instanceof LaneLeft)) {
          console.error('Face search failed', error);
          send({ step: 'done', ok: false });
        }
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
      // no-transform: compressing would hold the progress lines back.
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}

/** The wall photos with this face, closest first. */
async function photosWith(selfie: Descriptor) {
  const [photos, index, posters] = await Promise.all([
    getData().photos.list('approved'),
    loadFaceIndex(),
    posterNames(),
  ]);
  const onWall = new Map(photos.map((p) => [p.id, p]));
  // Only photos still on the wall: a rejected photo's faces never match.
  const matches = matchPhotos(
    selfie,
    [...index].filter(([id]) => onWall.has(id)),
  );
  return {
    ok: true,
    // How many wall photos have been read for faces, so the phone can say
    // when the secretariat has not read them yet.
    read: [...index.keys()].filter((id) => onWall.has(id)).length,
    total: onWall.size,
    photos: matches.map((m) => {
      const p = onWall.get(m.photoId)!;
      return { id: p.id, caption: p.caption, by: posters.get(p.deviceId) ?? '', sure: m.sure };
    }),
  };
}
