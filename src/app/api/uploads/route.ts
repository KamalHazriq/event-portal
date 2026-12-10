/**
 * The secretariat uploading a poster or PDF handout, or removing one. A plain
 * form POST that answers with a redirect, so it works with no JavaScript.
 * Only PDFs and images are kept: slides stay as company links.
 */
import { NextResponse } from 'next/server';

import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { newId } from '@/lib/ids';
import { LIMITS, rateLimit } from '@/lib/rate-limit';
import { plainText } from '@/lib/text';
import { recordActivity } from '@/modules/admins/record';
import {
  detectUpload,
  parseTarget,
  safeFileName,
  UPLOAD_LIMITS,
  uploadUrl,
} from '@/modules/uploads/logic';
import { attachUpload, detachUpload } from '@/modules/uploads/server';

function back(params: Record<string, string>): NextResponse {
  const query = new URLSearchParams({ tab: 'resources', ...params }).toString();
  return new NextResponse(null, {
    status: 303,
    headers: { Location: `/admin/event-info?${query}#upload` },
  });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;
  const operator = auth.session.operator;

  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > UPLOAD_LIMITS.maxFileBytes + 64 * 1024) return back({ up: 'too-big' });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return back({ up: 'no-file' });
  }

  const data = getData();

  if (form.get('intent') === 'remove') {
    const id = plainText(form.get('id'), 40);
    const found = await data.uploads.get(id);
    if (found) {
      await detachUpload(uploadUrl(id));
      await data.uploads.remove(id);
      await recordActivity(`Removed the file "${found.title || found.name}"`, operator);
    }
    return back({ up: 'removed' });
  }

  if (!rateLimit(`upload:${operator}`, LIMITS.upload).allowed) return back({ up: 'too-many' });

  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return back({ up: 'no-file' });
  if (file.size > UPLOAD_LIMITS.maxFileBytes) return back({ up: 'too-big' });
  if ((await data.uploads.list()).length >= UPLOAD_LIMITS.maxFiles) return back({ up: 'full' });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectUpload(bytes);
  if (!kind) return back({ up: 'wrong-type' });

  const id = newId();
  const title = plainText(form.get('title'), 160) || plainText(file.name, 160);
  await data.uploads.add({
    id,
    name: safeFileName(file.name, kind.extension),
    title,
    mime: kind.mime,
    sizeBytes: bytes.byteLength,
    data: bytes,
    byOperator: operator,
  });

  const target = parseTarget(form.get('for'));
  const attached = await attachUpload(target, uploadUrl(id), title);
  await recordActivity(`Uploaded the file "${title}"`, operator);
  return back({ up: attached ? 'ok' : 'stored', id });
}
