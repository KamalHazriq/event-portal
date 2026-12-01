/**
 * Serves one photo. Approved photos are public, since they are on the big
 * screen anyway. Anything still waiting, or rejected, is for the secretariat
 * only.
 */
import { getData } from '@/data';
import { getAdminSession } from '@/lib/admin-guard';
import { plainText } from '@/lib/text';
import { cachedImage, keepImage } from '@/modules/photos/image-cache';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id: raw } = await params;
  const id = plainText(raw, 64);
  const query = new URL(request.url).searchParams;
  const size = query.get('size') === 'thumb' ? 'thumb' : 'full';
  const download = query.get('download') === '1' && size === 'full';

  // An approved photo many phones are looking at: from memory, not the database.
  const kept = cachedImage(id, size);
  if (kept) return send(kept, true, download ? id : null);

  const found = await getData().photos.image(id, size);
  if (!found) return new Response('Not found', { status: 404 });

  const approved = found.photo.status === 'approved';
  if (!approved && !(await getAdminSession())) return new Response('Not found', { status: 404 });
  const bytes = new Uint8Array(found.bytes);
  if (approved) keepImage(id, size, bytes);
  return send(bytes, approved, download && approved ? id : null);
}

function send(bytes: Uint8Array, approved: boolean, saveAs: string | null = null): Response {
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'image/jpeg',
      ...(saveAs
        ? { 'Content-Disposition': `attachment; filename="power-summit-${saveAs.slice(0, 8)}.jpg"` }
        : {}),
      'X-Content-Type-Options': 'nosniff',
      // A photo never changes once sent, so each phone keeps its copy for a day:
      // the photo wall and the projector slideshow stop downloading it again.
      // Private, so no shared cache holds it. A photo rejected later drops out
      // of every list at once, so nothing asks for the kept copy again.
      'Cache-Control': approved ? 'private, max-age=86400' : 'private, no-store',
    },
  });
}
