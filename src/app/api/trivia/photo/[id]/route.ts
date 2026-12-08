/** A photo the secretariat uploaded for a Did you know fact. Small, and public on Home. */
import { getData } from '@/data';
import { plainText } from '@/lib/text';
import { safePhoto } from '@/modules/loop/logic';
import { FACT_PHOTO_PREFIX } from '@/modules/trivia/facts';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  const raw = await getData().settings.get(`${FACT_PHOTO_PREFIX}${plainText(id, 40)}`);
  const photo = safePhoto(raw);
  if (!photo) return new Response('Not found', { status: 404 });
  const bytes = Buffer.from(photo.slice(photo.indexOf(',') + 1), 'base64');
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'image/jpeg',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
