/**
 * "Find photos of me": the phone sends the numbers its face model made from a
 * selfie (never the selfie itself) and gets back the photos with that face.
 * Nothing from the search is stored. Test feature, see faceSearchAllowed.
 */
import { getData } from '@/data';
import { LIMITS, rateLimit } from '@/lib/rate-limit';
import { deviceIdOrNew } from '@/modules/backup/server';
import { isDescriptor, matchPhotos } from '@/modules/faces/logic';
import { faceSearchAllowed, loadFaceIndex } from '@/modules/faces/server';
import { posterNames } from '@/modules/photos/posters';

export async function POST(request: Request): Promise<Response> {
  if (!faceSearchAllowed()) return Response.json({ ok: false }, { status: 404 });

  const body = (await request.json().catch(() => null)) as { descriptor?: unknown } | null;
  if (!isDescriptor(body?.descriptor)) return Response.json({ ok: false }, { status: 400 });

  const deviceId = await deviceIdOrNew();
  if (!rateLimit(`face-search:${deviceId}`, LIMITS.faceSearch).allowed) {
    return Response.json({ ok: false, state: 'slow-down' }, { status: 429 });
  }

  const [photos, index, posters] = await Promise.all([
    getData().photos.list('approved'),
    loadFaceIndex(),
    posterNames(),
  ]);
  const onWall = new Map(photos.map((p) => [p.id, p]));
  // Only photos still on the wall: a rejected photo's faces never match.
  const matches = matchPhotos(
    body.descriptor,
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
