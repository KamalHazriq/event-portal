/**
 * Every approved photo as one zip, for after the event. Admin only.
 * `?day=day-0|day-1|...` keeps one day (Day 0 is before the event); anything
 * else gives every day.
 */
import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { zipStream, type ZipEntry } from '@/lib/xlsx/zip';
import { photoDayOf, resolvePhotoDay, zipName } from '@/modules/photos/logic';
import { wallClockInZone } from '@/lib/time';
import { localDateTime } from '@/modules/reports/logic';
import { recordActivity } from '@/modules/admins/record';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const config = getEventConfig();
  const day = resolvePhotoDay(new URL(request.url).searchParams.get('day'), config.days);
  await recordActivity(
    `Downloaded the approved photos (${day === 'all' ? 'all days' : day})`,
    auth.session.operator,
  );
  const data = getData();
  // Oldest first, so the numbering follows the event.
  const approved = (await data.photos.list('approved'))
    .reverse()
    .filter(
      (p) =>
        day === 'all' ||
        photoDayOf(
          wallClockInZone(config.event.timezone, new Date(p.createdAt)).date,
          config.days,
        ) === day,
    );

  // One photo at a time, read from the database only as the zip is sent.
  async function* entries(): AsyncGenerator<ZipEntry> {
    const captions = ['file,caption,sent'];
    for (const [i, photo] of approved.entries()) {
      const found = await data.photos.image(photo.id, 'full');
      if (!found) continue;
      // A leading = + - or @ would run as a formula when the CSV opens in Excel.
      const safe = /^[=+\-@]/.test(photo.caption) ? `'${photo.caption}` : photo.caption;
      const quoted = `"${safe.replace(/"/g, '""')}"`;
      captions.push(
        `${zipName(i)},${quoted},${localDateTime(photo.createdAt, config.event.timezone)}`,
      );
      yield { name: zipName(i), data: Buffer.from(found.bytes), store: true };
    }
    yield { name: 'captions.csv', data: Buffer.from(captions.join('\n'), 'utf8') };
  }

  const slug = config.event.shortName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'event';
  const suffix = day === 'all' ? '' : `-${day}`;
  return new Response(zipStream(entries()), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${slug}-photos${suffix}.zip"`,
      'Cache-Control': 'no-store',
    },
  });
}
