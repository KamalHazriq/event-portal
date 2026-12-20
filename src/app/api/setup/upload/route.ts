/**
 * Uploading a filled-in setup Excel. Nothing changes yet: the file is read,
 * checked, and kept for the preview on Set up an event, where Confirm puts
 * it in. A plain form POST answering with a redirect.
 */
import { NextResponse } from 'next/server';

import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { loadFileConfig } from '@/lib/config';
import { LIMITS, rateLimit } from '@/lib/rate-limit';
import { readXlsx, XlsxError } from '@/lib/xlsx/read';
import { readSetup } from '@/modules/setup/logic';
import { PENDING_KEY, type PendingSetup } from '@/modules/setup/server';

const MAX_BYTES = 3 * 1024 * 1024;

function back(result: string): NextResponse {
  return new NextResponse(null, {
    status: 303,
    headers: { Location: `/admin/setup?result=${result}` },
  });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;
  const operator = auth.session.operator;
  if (!rateLimit(`setup-upload:${operator}`, LIMITS.attendeeUpload).allowed) {
    return back('too-many');
  }
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BYTES + 64 * 1024) {
    return back('too-big');
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return back('no-file');
  }
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return back('no-file');
  if (file.size > MAX_BYTES) return back('too-big');
  if (!/\.xlsx$/i.test(file.name)) return back('wrong-type');

  let sheets;
  try {
    sheets = readXlsx(Buffer.from(await file.arrayBuffer()), { maxRows: 3000 });
  } catch (error) {
    if (error instanceof XlsxError) return back('unreadable');
    throw error;
  }
  const result = readSetup(sheets, loadFileConfig());
  const pending: PendingSetup = {
    fileName: file.name.slice(0, 120),
    uploadedAt: new Date().toISOString(),
    uploadedBy: operator,
    ...result,
  };
  await getData().settings.set(PENDING_KEY, JSON.stringify(pending));
  return back('read');
}
