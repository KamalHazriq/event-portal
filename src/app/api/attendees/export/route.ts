/**
 * The participant list as an Excel file. Admin only.
 *
 * The columns are the ones the upload reads (no, staff_no, name, title,
 * department, remark, email), so the file can be corrected in Excel and
 * uploaded again: people are matched by staff number, never duplicated.
 */
import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { LIMITS, rateLimit } from '@/lib/rate-limit';
import { wallClockInZone } from '@/lib/time';
import { writeXlsx } from '@/lib/xlsx/write';
import { recordActivity } from '@/modules/admins/record';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const limit = rateLimit(`report:${auth.session.operator}`, LIMITS.report);
  if (!limit.allowed) {
    return new Response('Too many downloads in a row. Wait a minute and try again.', {
      status: 429,
      headers: { 'Retry-After': String(limit.retryAfter) },
    });
  }

  const config = getEventConfig();
  const people = await getData().attendees.list();
  const file = writeXlsx([
    {
      name: 'Attendees',
      rows: [
        ['no', 'staff_no', 'name', 'title', 'department', 'remark', 'email', 'secretariat'],
        ...people.map((p) => [
          p.no,
          p.staffNo,
          p.name,
          p.title,
          p.department,
          p.remark,
          p.email ?? '',
          // For reading only: the upload ignores it. Change it on the person's page.
          p.isSecretariat ? 'yes' : '',
        ]),
      ],
    },
  ]);
  await recordActivity(`Downloaded the attendee list (${people.length})`, auth.session.operator);

  const date = wallClockInZone(config.event.timezone, new Date()).date;
  const slug = config.event.shortName.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${slug}-attendees-${date}.xlsx"`,
      // It holds names: never let a proxy or the browser keep a copy.
      'Cache-Control': 'no-store',
    },
  });
}
