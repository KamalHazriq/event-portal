/**
 * Reading faces into the index, for the secretariat. The face model runs in
 * the secretariat's browser (Face search page); this only keeps the numbers.
 * GET: what is left to read. POST: one photo's faces. DELETE: every face.
 */
import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { LIMITS, rateLimit } from '@/lib/rate-limit';
import { plainText } from '@/lib/text';
import { encodeFaces, FACE_PREFIX, isDescriptor, MAX_FACES_PER_PHOTO } from '@/modules/faces/logic';
import { deleteAllFaces, faceSearchAllowed, faceStatus } from '@/modules/faces/server';

export async function GET(): Promise<Response> {
  if (!faceSearchAllowed()) return Response.json({ ok: false }, { status: 404 });
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;
  return Response.json({ ok: true, ...(await faceStatus()) });
}

export async function POST(request: Request): Promise<Response> {
  if (!faceSearchAllowed()) return Response.json({ ok: false }, { status: 404 });
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;
  if (!rateLimit(`face-index:${auth.session.operator}`, LIMITS.faceIndex).allowed) {
    return Response.json({ ok: false, state: 'slow-down' }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const photoId = plainText(body?.photoId, 64);
  const faces = body?.faces;
  if (
    !photoId ||
    !Array.isArray(faces) ||
    faces.length > MAX_FACES_PER_PHOTO ||
    !faces.every(isDescriptor)
  ) {
    return Response.json({ ok: false }, { status: 400 });
  }
  const photo = (await getData().photos.list('approved')).find((p) => p.id === photoId);
  if (!photo) return Response.json({ ok: false }, { status: 404 });

  await getData().settings.set(FACE_PREFIX + photoId, encodeFaces(faces));
  return Response.json({ ok: true });
}

export async function DELETE(): Promise<Response> {
  if (!faceSearchAllowed()) return Response.json({ ok: false }, { status: 404 });
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;
  const removed = await deleteAllFaces();
  return Response.json({ ok: true, removed });
}
