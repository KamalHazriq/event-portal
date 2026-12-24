/**
 * The secretariat uploading a poster or PDF handout, or removing one. A plain
 * form POST that answers with a redirect, so it works with no JavaScript.
 * Only PDFs and images are kept. Slides go up as a PDF (Save as PDF in
 * PowerPoint), or stay as a company link.
 */
import { NextResponse } from 'next/server';

import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { refreshConfigOverlay } from '@/lib/config-sync';
import { newId } from '@/lib/ids';
import { LIMITS, rateLimit } from '@/lib/rate-limit';
import { plainText } from '@/lib/text';
import { recordActivity } from '@/modules/admins/record';
import {
  detectUpload,
  parseTarget,
  safeFileName,
  UPLOAD_LIMITS,
  uploadIdFromUrl,
  uploadUrl,
} from '@/modules/uploads/logic';
import { attachUpload, detachUpload } from '@/modules/uploads/server';
import { SETTING_KEYS } from '@/modules/feedback/logic';

function back(params: Record<string, string>): NextResponse {
  const query = new URLSearchParams({ tab: 'resources', ...params }).toString();
  return new NextResponse(null, {
    status: 303,
    headers: { Location: `/admin/event-info?${query}#upload` },
  });
}

/** Back to a speaker on the Agenda page, after their photo was changed. */
function backToSpeaker(id: string, photo: string): NextResponse {
  const query = new URLSearchParams({ openSpeaker: id, photo }).toString();
  return new NextResponse(null, {
    status: 303,
    headers: { Location: `/admin/agenda?${query}#p-${id}` },
  });
}

/** Back to a session on the Agenda page, after its slides were changed. */
function backToSession(id: string, slides: string): NextResponse {
  const query = new URLSearchParams({ open: id, slides }).toString();
  return new NextResponse(null, {
    status: 303,
    headers: { Location: `/admin/agenda?${query}#s-${id}` },
  });
}

/** Back to the whole-summit feedback page, after the thank-you photo was changed. */
function backToThanks(photo: string): NextResponse {
  return new NextResponse(null, {
    status: 303,
    headers: { Location: `/admin/feedback/event?photo=${photo}#thanks-photo` },
  });
}

/**
 * The forms get their redirect. "Upload many at once" asks for JSON instead
 * and gets the same short result ("ok", "too-big") without loading a page.
 */
export async function POST(request: Request): Promise<Response> {
  const response = await handle(request);
  const location = response.headers.get('Location');
  if (!location || !request.headers.get('accept')?.includes('application/json')) return response;
  const query = new URL(location, 'http://localhost').searchParams;
  const result = query.get('up') ?? query.get('slides') ?? query.get('photo') ?? 'failed';
  return NextResponse.json({ result });
}

async function handle(request: Request): Promise<Response> {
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

  // A speaker's own photo: uploaded and attached here, the old one let go.
  const target = parseTarget(form.get('for'));
  if (target.kind === 'speaker') {
    const speakerId = target.id;
    await refreshConfigOverlay(true);
    const before = getEventConfig().speakers.find((s) => s.id === speakerId)?.photoPath ?? '';
    const oldId = uploadIdFromUrl(before);
    if (form.get('intent') === 'remove') {
      if (oldId) {
        await detachUpload(before);
        await data.uploads.remove(oldId);
        await recordActivity('Removed a speaker photo', operator);
      }
      return backToSpeaker(speakerId, 'removed');
    }
    if (!rateLimit(`upload-file:${operator}`, LIMITS.uploadFile).allowed) {
      return backToSpeaker(speakerId, 'too-many');
    }
    const file = form.get('file');
    if (!(file instanceof File) || file.size === 0) return backToSpeaker(speakerId, 'no-file');
    if (file.size > UPLOAD_LIMITS.maxFileBytes) return backToSpeaker(speakerId, 'too-big');
    if ((await data.uploads.list()).length >= UPLOAD_LIMITS.maxFiles) {
      return backToSpeaker(speakerId, 'full');
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = detectUpload(bytes);
    if (!kind || !kind.mime.startsWith('image/')) return backToSpeaker(speakerId, 'wrong-type');
    const id = newId();
    await data.uploads.add({
      id,
      name: safeFileName(file.name, kind.extension),
      title: 'Speaker photo',
      mime: kind.mime,
      sizeBytes: bytes.byteLength,
      data: bytes,
      byOperator: operator,
    });
    // Only a PNG or WebP can be see-through; the browser checked the corners.
    const cutout = form.get('cutout') === '1' && kind.mime !== 'image/jpeg';
    if (!(await attachUpload(target, uploadUrl(id), 'Speaker photo', { cutout }))) {
      await data.uploads.remove(id);
      return backToSpeaker(speakerId, 'failed');
    }
    if (oldId && oldId !== id) await data.uploads.remove(oldId);
    await recordActivity('Uploaded a speaker photo', operator);
    return backToSpeaker(speakerId, 'ok');
  }

  // The team photo on the thank-you screen of the whole-summit feedback form.
  if (target.kind === 'thanks') {
    const before = (await data.settings.get(SETTING_KEYS.thanksPhoto)) ?? '';
    const oldId = uploadIdFromUrl(before);
    if (form.get('intent') === 'remove') {
      await data.settings.remove(SETTING_KEYS.thanksPhoto);
      if (oldId) await data.uploads.remove(oldId);
      await recordActivity('Removed the feedback thank-you photo', operator);
      return backToThanks('removed');
    }
    if (!rateLimit(`upload-file:${operator}`, LIMITS.uploadFile).allowed)
      return backToThanks('too-many');
    const file = form.get('file');
    if (!(file instanceof File) || file.size === 0) return backToThanks('no-file');
    if (file.size > UPLOAD_LIMITS.maxFileBytes) return backToThanks('too-big');
    if ((await data.uploads.list()).length >= UPLOAD_LIMITS.maxFiles) return backToThanks('full');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = detectUpload(bytes);
    if (!kind || !kind.mime.startsWith('image/')) return backToThanks('wrong-type');
    const id = newId();
    await data.uploads.add({
      id,
      name: safeFileName(file.name, kind.extension),
      title: 'Feedback thank-you photo',
      mime: kind.mime,
      sizeBytes: bytes.byteLength,
      data: bytes,
      byOperator: operator,
    });
    await data.settings.set(SETTING_KEYS.thanksPhoto, uploadUrl(id));
    if (oldId && oldId !== id) await data.uploads.remove(oldId);
    await recordActivity('Uploaded the feedback thank-you photo', operator);
    return backToThanks('ok');
  }

  // A session's slides, as a PDF: uploaded and attached here, the old file let go.
  if (target.kind === 'slides') {
    const sessionId = target.id;
    await refreshConfigOverlay(true);
    const before =
      getEventConfig()
        .days.flatMap((d) => d.sessions)
        .find((s) => s.id === sessionId)?.slidesUrl ?? '';
    const oldId = uploadIdFromUrl(before);
    if (form.get('intent') === 'remove') {
      if (oldId) {
        await detachUpload(before);
        await data.uploads.remove(oldId);
        await recordActivity('Removed the slides of a session', operator);
      }
      return backToSession(sessionId, 'removed');
    }
    if (!rateLimit(`upload-file:${operator}`, LIMITS.uploadFile).allowed) {
      return backToSession(sessionId, 'too-many');
    }
    const file = form.get('file');
    if (!(file instanceof File) || file.size === 0) return backToSession(sessionId, 'no-file');
    if (file.size > UPLOAD_LIMITS.maxFileBytes) return backToSession(sessionId, 'too-big');
    if ((await data.uploads.list()).length >= UPLOAD_LIMITS.maxFiles) {
      return backToSession(sessionId, 'full');
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = detectUpload(bytes);
    if (!kind || kind.mime !== 'application/pdf') return backToSession(sessionId, 'wrong-type');
    const id = newId();
    await data.uploads.add({
      id,
      name: safeFileName(file.name, kind.extension),
      title: 'Slides',
      mime: kind.mime,
      sizeBytes: bytes.byteLength,
      data: bytes,
      byOperator: operator,
    });
    if (!(await attachUpload(target, uploadUrl(id), 'Slides'))) {
      await data.uploads.remove(id);
      return backToSession(sessionId, 'failed');
    }
    if (oldId && oldId !== id) await data.uploads.remove(oldId);
    await recordActivity('Uploaded the slides of a session', operator);
    return backToSession(sessionId, 'ok');
  }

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

  if (!rateLimit(`upload-file:${operator}`, LIMITS.uploadFile).allowed)
    return back({ up: 'too-many' });

  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return back({ up: 'no-file' });
  if (file.size > UPLOAD_LIMITS.maxFileBytes) return back({ up: 'too-big' });
  if ((await data.uploads.list()).length >= UPLOAD_LIMITS.maxFiles) return back({ up: 'full' });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectUpload(bytes);
  if (!kind) return back({ up: 'wrong-type' });

  const id = newId();
  const typed = plainText(form.get('title'), 160);
  const title = typed || plainText(file.name, 160);
  await data.uploads.add({
    id,
    name: safeFileName(file.name, kind.extension),
    title,
    mime: kind.mime,
    sizeBytes: bytes.byteLength,
    data: bytes,
    byOperator: operator,
  });

  // A poster's typed title becomes its name on the Recap page (such as "Group A: …").
  const attached = await attachUpload(target, uploadUrl(id), title, {
    label: typed ? typed.slice(0, 120) : undefined,
  });
  await recordActivity(`Uploaded the file "${title}"`, operator);
  return back({ up: attached ? 'ok' : 'stored', id });
}
