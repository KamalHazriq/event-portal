/**
 * The setup Excel: filled with the current event, or with ?blank=1 an empty
 * one with an example row on each sheet. Secretariat only.
 */
import { requireAdminApi } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { writeXlsx } from '@/lib/xlsx/write';
import { setupTemplate } from '@/modules/setup/logic';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;
  const blank = new URL(request.url).searchParams.get('blank') === '1';
  const config = getEventConfig();
  const file = writeXlsx(setupTemplate(config, blank));
  const name = blank
    ? 'event-setup-blank.xlsx'
    : `event-setup-${config.event.shortName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'event'}.xlsx`;
  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
    },
  });
}
