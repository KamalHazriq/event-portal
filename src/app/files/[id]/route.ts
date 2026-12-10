/**
 * An uploaded poster or PDF, for attendees. Behind the event code like every
 * other page. Opens in the browser; the name is kept for saving it.
 */
import { getData } from '@/data';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) return new Response('Not found', { status: 404 });
  const file = await getData().uploads.get(id);
  if (!file) return new Response('Not found', { status: 404 });
  return new Response(Buffer.from(file.data), {
    headers: {
      'Content-Type': file.mime,
      'Content-Length': String(file.sizeBytes),
      'Content-Disposition': `inline; filename="${file.name}"`,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
