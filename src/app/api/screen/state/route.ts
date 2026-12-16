import { NextResponse } from 'next/server';

import { requireAdminApi } from '@/lib/admin-guard';
import { screenStateVersion } from '@/modules/big-screen/state';

export const dynamic = 'force-dynamic';

/** The big screen's fingerprint (see screenStateVersion). Secretariat only. */
export async function GET() {
  const auth = await requireAdminApi();
  if (!auth.ok) return NextResponse.json({ ok: false }, { status: 401 });
  const v = await screenStateVersion().catch(() => null);
  return NextResponse.json({ ok: v !== null, v }, { headers: { 'Cache-Control': 'no-store' } });
}
