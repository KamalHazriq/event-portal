/**
 * "Find photos of me": the phone sends a selfie (a JPEG); the server reads
 * the face in memory and answers with the photos that have it. The selfie
 * and its face are never stored. Test feature, see faceSearchAllowed.
 *
 * A JSON body with ready-made face numbers ({ descriptor }) also works; the
 * end-to-end tests use it, since they have no real faces.
 */
import { getData } from '@/data';
import { LIMITS, rateLimit } from '@/lib/rate-limit';
import { deviceIdOrNew } from '@/modules/backup/server';
import { isDescriptor, matchPhotos, type Descriptor } from '@/modules/faces/logic';
import { faceModelReady, readSelfie } from '@/modules/faces/reader';
import { faceSearchAllowed, loadFaceIndex } from '@/modules/faces/server';

export const maxDuration = 60;

/** A phone selfie, made smaller on the phone first, is well under this. */
const MAX_SELFIE_BYTES = 8 * 1024 * 1024;
import { posterNames } from '@/modules/photos/posters';

export async function POST(request: Request): Promise<Response> {
  if (!faceSearchAllowed()) return Response.json({ ok: false }, { status: 404 });

  const deviceId = await deviceIdOrNew();
  if (!rateLimit(`face-search:${deviceId}`, LIMITS.faceSearch).allowed) {
    return Response.json({ ok: false, state: 'slow-down' }, { status: 429 });
  }

  let selfie: Descriptor;
  if ((request.headers.get('content-type') ?? '').includes('application/json')) {
    const body = (await request.json().catch(() => null)) as { descriptor?: unknown } | null;
    if (!isDescriptor(body?.descriptor)) return Response.json({ ok: false }, { status: 400 });
    selfie = body.descriptor;
  } else {
    if (!faceModelReady()) return Response.json({ ok: false, state: 'not-ready' }, { status: 503 });
    const form = await request.formData().catch(() => null);
    const file = form?.get('selfie');
    if (!(file instanceof Blob) || file.size === 0 || file.size > MAX_SELFIE_BYTES) {
      return Response.json({ ok: false, state: 'bad-picture' }, { status: 400 });
    }
    const read = await readSelfie(new Uint8Array(await file.arrayBuffer()));
    if (!read.ok) return Response.json({ ok: false, state: read.why }, { status: 422 });
    selfie = read.face;
  }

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
  return Response.json({
    ok: true,
    // How many wall photos have been read for faces, so the phone can say
    // when the secretariat has not read them yet.
    read: [...index.keys()].filter((id) => onWall.has(id)).length,
    total: onWall.size,
    photos: matches.map((m) => {
      const p = onWall.get(m.photoId)!;
      return { id: p.id, caption: p.caption, by: posters.get(p.deviceId) ?? '', sure: m.sure };
    }),
  });
}
