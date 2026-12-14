import { formatShortDate, wallClockInZone } from '@/lib/time';
import { localClock } from '@/modules/reports/logic';
import { PhotoOpen } from '@/modules/photos/components/PhotoOpen';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { getData } from '@/data';
import { photosInHighQuality } from '@/modules/photos/quality';
import { getEventConfig } from '@/lib/config';
import { DEVICE_COOKIE, readDeviceId } from '@/lib/device';
import Link from 'next/link';
import { currentPlayer } from '@/modules/points/server';
import { PhotoLike } from '@/modules/photos/components/PhotoLike';
import { isPhotoSession, PHOTO_SESSION_PREFIX, photoLikes } from '@/modules/photos/social';
import { COMMENT_MESSAGES, MAX_COMMENT } from '@/modules/talk/logic';
import { ShortList } from '@/components/ShortList';
import { posterNames } from '@/modules/photos/posters';
import { PhotoUploader } from '@/modules/photos/components/PhotoUploader';
import { moderationOn, PHOTO_KEYS } from '@/modules/photos/logic';
import { buttonClass, fieldClass } from '@/components/ui/classes';
import { PageHero } from '@/components/PageHero';
import { LoadedImg } from '@/components/LoadedImg';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Photo wall' };

/** Attendees share photos for the big screen slideshow. */
export default async function PhotosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const openId = typeof query.open === 'string' ? query.open : null;
  const notice = typeof query.state === 'string' ? COMMENT_MESSAGES[query.state] : undefined;
  const config = getEventConfig();
  const sharedWhen = (iso: string) => {
    const date = wallClockInZone(config.event.timezone, new Date(iso)).date;
    const day = config.days.find((d) => d.date === date);
    return `${day ? day.label : formatShortDate(date, config.event.timezone)}, ${localClock(iso, config.event.timezone)}`;
  };
  if (!config.features.photoWall) notFound();

  const store = await cookies();
  const deviceId = readDeviceId(store.get(DEVICE_COOKIE)?.value);
  const data = getData();
  const [alreadySent, moderation, onTheWall] = await Promise.all([
    deviceId ? data.photos.countByDevice(deviceId) : Promise.resolve(0),
    data.settings.get(PHOTO_KEYS.moderation),
    data.photos.list('approved'),
  ]);
  const moderated = moderationOn(moderation);
  const [likes, me, allComments, posters] = await Promise.all([
    photoLikes(deviceId),
    config.features.comments ? currentPlayer() : Promise.resolve(null),
    config.features.comments ? data.comments.listApproved() : Promise.resolve([]),
    posterNames(),
  ]);
  const commentsByPhoto = new Map<string, typeof allComments>();
  for (const c of allComments) {
    if (!isPhotoSession(c.sessionId)) continue;
    const id = c.sessionId.slice(PHOTO_SESSION_PREFIX.length);
    commentsByPhoto.set(id, [...(commentsByPhoto.get(id) ?? []), c]);
  }

  return (
    <div className="space-y-5 pb-2">
      <PageHero title="Photo wall" icon="image" />

      {notice ? (
        <p
          role="status"
          className={`rounded-lg border p-3 text-sm font-semibold ${
            notice.good ? 'border-success text-success' : 'border-warning text-warning'
          }`}
        >
          {notice.text}
        </p>
      ) : null}

      <PhotoUploader
        alreadySent={alreadySent}
        moderated={moderated}
        highQuality={photosInHighQuality()}
      />

      <section aria-labelledby="wall" className="space-y-3 pt-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="wall" className="text-lg font-bold text-ink">
            On the wall
          </h2>
          <span className="text-sm tabular-nums text-ink-soft">
            {onTheWall.length} {onTheWall.length === 1 ? 'photo' : 'photos'}
          </span>
        </div>
        {onTheWall.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line p-6 text-center text-ink-soft">
            No photos yet. Be the first to share one.
          </p>
        ) : (
          // Two across on a phone, so a busy wall is not one long column. A card whose
          // comments are open takes the whole row (photo-card in globals.css).
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {onTheWall.map((photo) => {
              const comments = commentsByPhoto.get(photo.id) ?? [];
              return (
                <li
                  key={photo.id}
                  id={`photo-${photo.id}`}
                  className="photo-card scroll-mt-20 overflow-hidden rounded-lg border border-line bg-surface"
                >
                  <PhotoOpen
                    photoId={photo.id}
                    caption={photo.caption}
                    by={posters.get(photo.deviceId)}
                  >
                    <LoadedImg
                      src={`/api/photos/${photo.id}?size=thumb`}
                      alt={photo.caption || 'A photo from the event'}
                      loading="lazy"
                      className="aspect-[4/3] h-auto w-full object-cover"
                    />
                  </PhotoOpen>
                  <div className="space-y-2 p-2.5 sm:p-3">
                    <p className="line-clamp-2 text-sm text-ink">{photo.caption || ' '}</p>
                    {/* When it was shared: the event day and the time there. */}
                    <p className="text-xs text-ink-soft">
                      {posters.get(photo.deviceId) ? (
                        <span className="font-semibold text-ink">
                          {posters.get(photo.deviceId)} ·{' '}
                        </span>
                      ) : null}
                      <time dateTime={photo.createdAt}>{sharedWhen(photo.createdAt)}</time>
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <PhotoLike
                        photoId={photo.id}
                        likes={likes.counts.get(photo.id) ?? 0}
                        liked={likes.mine.has(photo.id)}
                      />
                      <a
                        href={`/api/photos/${photo.id}?download=1`}
                        download
                        aria-label={
                          photo.caption ? `Save the photo: ${photo.caption}` : 'Save the photo'
                        }
                        className={buttonClass('secondary', 'sm', 'rounded-full px-3 text-primary')}
                      >
                        Save
                      </a>
                    </div>
                    {config.features.comments ? (
                      <details open={openId === photo.id}>
                        <summary className="cursor-pointer text-sm font-semibold text-ink">
                          Comments ({comments.length})
                        </summary>
                        {/* Newest first: the latest three, the rest behind Show all. */}
                        <ShortList className="mt-2 space-y-2">
                          {[...comments]
                            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                            .map((c) => (
                              <li key={c.id} className="rounded-lg bg-canvas p-2 text-sm">
                                <p className="text-ink">{c.text}</p>
                                <p className="text-xs text-ink-soft">{c.name}</p>
                              </li>
                            ))}
                        </ShortList>
                        {me ? (
                          <form
                            action="/api/photos/social"
                            method="post"
                            className="mt-2 space-y-2"
                          >
                            <input type="hidden" name="action" value="comment" />
                            <input type="hidden" name="photoId" value={photo.id} />
                            <label className="block text-sm font-semibold text-ink">
                              Add a comment
                              <input
                                name="text"
                                required
                                maxLength={MAX_COMMENT}
                                className={fieldClass('mt-1 block w-full font-normal')}
                              />
                            </label>
                            <button type="submit" className={buttonClass('primary', 'sm')}>
                              Post comment
                            </button>
                          </form>
                        ) : (
                          <p className="mt-2 text-sm text-ink-soft">
                            To comment, choose your name first.{' '}
                            <Link
                              href="/welcome?next=/photos"
                              className="font-semibold text-primary"
                            >
                              Find my name
                            </Link>
                          </p>
                        )}
                      </details>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <noscript>
        <p className="rounded-lg border border-warning p-3 text-sm text-warning">
          Sharing photos needs JavaScript switched on, because each photo is shrunk on your phone
          before it is sent.
        </p>
      </noscript>
    </div>
  );
}
