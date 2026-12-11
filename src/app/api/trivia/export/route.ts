/**
 * The "Did you know" facts as an Excel file: the list Home shows now
 * (the secretariat's edits, or the built-in list). Admin only. Text only,
 * no photos.
 */
import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { wallClockInZone } from '@/lib/time';
import { writeXlsx } from '@/lib/xlsx/write';
import { recordActivity } from '@/modules/admins/record';
import { FACTS, FACTS_KEY, parseFacts } from '@/modules/trivia/facts';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const config = getEventConfig();
  const facts = parseFacts(await getData().settings.get(FACTS_KEY)) ?? FACTS;
  const file = writeXlsx([
    {
      name: 'Did you know',
      rows: [['no', 'topic', 'fact'], ...facts.map((f, i) => [i + 1, f.topic, f.text])],
    },
  ]);
  await recordActivity(
    `Downloaded the Did you know facts (${facts.length})`,
    auth.session.operator,
  );

  const date = wallClockInZone(config.event.timezone, new Date()).date;
  const slug = config.event.shortName.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${slug}-did-you-know-${date}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
}
