/**
 * Likes and comments on a photo on the wall. A like needs no name; a comment
 * carries the name this phone signed in with, like every other comment.
 */
import { getData } from '@/data';
import { getEventConfig } from '@/lib/config';
import { LIMITS, rateLimit } from '@/lib/rate-limit';
import { multilineText, plainText } from '@/lib/text';
import { deviceIdOrNew } from '@/modules/backup/server';
import { likePhoto, photoSessionId, unlikePhoto } from '@/modules/photos/social';
import {
  COMMENT_KEYS,
  commentsNeedApproval,
  MAX_COMMENT,
  MAX_COMMENT_NAME,
  validateComment,
} from '@/modules/talk/logic';

function back(photoId: string, state: string): Response {
  return new Response(null, {
    status: 303,
    headers: {
      Location: `/photos?state=${encodeURIComponent(state)}&open=${encodeURIComponent(photoId)}#photo-${photoId}`,
    },
  });
}

export async function POST(request: Request): Promise<Response> {
  const config = getEventConfig();
  const form = await request.formData().catch(() => null);
  const photoId = plainText(form?.get('photoId'), 64);
  if (!form || !config.features.photoWall || !photoId) {
    return Response.json({ ok: false, state: 'closed' }, { status: 403 });
  }

  const data = getData();
  // Only a photo that is on the wall.
  const photo = (await data.photos.list('approved')).find((p) => p.id === photoId);
  if (!photo) return Response.json({ ok: false, state: 'gone' }, { status: 404 });

  const deviceId = await deviceIdOrNew();
  const wantsJson = (request.headers.get('accept') ?? '').includes('application/json');
  const action = plainText(form.get('action'), 12);

  if (action === 'like' || action === 'unlike') {
    // No limit on likes (15 Dec): people work through the whole wall.
    const result =
      action === 'like' ? await likePhoto(photoId, deviceId) : await unlikePhoto(photoId, deviceId);
    return wantsJson
      ? Response.json({ ok: true, ...result })
      : back(photoId, action === 'like' ? 'liked' : 'unliked');
  }

  if (action === 'comment') {
    // The comment sheet sends with fetch and asks for JSON; without the script
    // the form posts and the page comes back with the sheet open.
    const reply = (
      state: string,
      comment: { id: string; text: string; name: string; createdAt: string } | null = null,
    ) =>
      wantsJson
        ? Response.json({ ok: state === 'live' || state === 'posted', state, comment })
        : back(photoId, state);
    if (!config.features.comments) return reply('closed');
    if (!rateLimit(`photo-comment:${deviceId}`, LIMITS.comment).allowed) {
      return reply('slow-down');
    }
    const ownerId = await data.players.ownerOf(deviceId);
    const owner = ownerId ? await data.attendees.get(ownerId) : null;
    if (!owner) return reply('who');
    const text = multilineText(form.get('text'), MAX_COMMENT + 1).replace(/\s*\n\s*/g, ' ');
    const sessionId = photoSessionId(photoId);
    const checked = validateComment({ text });
    if (!checked.ok) return reply(checked.problem);
    const waits = commentsNeedApproval(await data.settings.get(COMMENT_KEYS.approval));
    const added = await data.comments.add({
      sessionId,
      text: text.trim(),
      status: waits ? 'pending' : 'approved',
      name: owner.name.slice(0, MAX_COMMENT_NAME),
      deviceId,
    });
    return reply(
      waits ? 'posted' : 'live',
      waits
        ? null
        : { id: added.id, text: added.text, name: added.name, createdAt: added.createdAt },
    );
  }

  return Response.json({ ok: false }, { status: 400 });
}
