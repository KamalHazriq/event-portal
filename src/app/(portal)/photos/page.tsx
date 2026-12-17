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
import { COMMENT_MESSAGES } from '@/modules/talk/logic';
import { PhotoComments } from '@/modules/photos/components/PhotoComments';
import { posterNames } from '@/modules/photos/posters';
import { PhotoUploader } from '@/modules/photos/components/PhotoUploader';
import { moderationOn, PHOTO_KEYS } from '@/modules/photos/logic';
import { Icon } from '@/components/icons';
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
  // Which day's photos: "all", or a day number (0 is before the first day).
  const dayParam = typeof query.day === 'string' ? query.day : 'all';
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
  // Each photo's day number: 1 for the first event day, 0 for anything before it.
  const dayOf = (iso: string): number => {
    const date = wallClockInZone(config.event.timezone, new Date(iso)).date;
    const index = config.days.findIndex((d) => d.date === date);
    if (index >= 0) return index + 1;
    return date < (config.days[0]?.date ?? '') ? 0 : config.days.length + 1;
  };
  const photoDay = new Map(onTheWall.map((p) => [p.id, dayOf(p.createdAt)]));
  const perDay = (n: number) => onTheWall.filter((p) => photoDay.get(p.id) === n).length;
  const filters = [
    { key: 'all', label: 'All', count: onTheWall.length },
    ...[0, ...config.days.map((_, i) => i + 1)]
      .map((n) => ({ key: String(n), label: `Day ${n}`, count: perDay(n) }))
      // Day 0 only when someone shared before the event began.
      .filter((f) => f.key !== '0' || f.count > 0),
  ];
  const chosen = filters.some((f) => f.key === dayParam) ? dayParam : 'all';
  const shown =
    chosen === 'all' ? onTheWall : onTheWall.filter((p) => String(photoDay.get(p.id)) === chosen);
  const commentsByPhoto = new Map<string, typeof allComments>();
  for (const c of allComments) {
    if (!isPhotoSession(c.sessionId)) continue;
    const id = c.sessionId.slice(PHOTO_SESSION_PREFIX.length);
    commentsByPhoto.set(id, [...(commentsByPhoto.get(id) ?? []), c]);
  }

  return (
    <div className="space-y-5 pb-2">
      <PageHero title="Photo wall" icon="image" />

      {notice && !openId ? (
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
            {shown.length} {shown.length === 1 ? 'photo' : 'photos'}
          </span>
        </div>
        {onTheWall.length > 0 ? (
          <nav aria-label="Photos by day" className="-mx-1 flex flex-wrap gap-2 px-1">
            {filters.map((f) => (
              <Link
                key={f.key}
                href={f.key === 'all' ? '/photos#wall' : `/photos?day=${f.key}#wall`}
                scroll={false}
                aria-current={chosen === f.key ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold no-underline ${
                  chosen === f.key
                    ? 'border-primary bg-primary text-on-primary'
                    : 'border-line bg-surface text-ink hover:border-primary'
                }`}
              >
                {f.label}
                <span className="tabular-nums opacity-80">{f.count}</span>
              </Link>
            ))}
          </nav>
        ) : null}
        {shown.length === 0 && onTheWall.length > 0 ? (
          <p className="rounded-xl border border-dashed border-line p-6 text-center text-ink-soft">
            No photos from that day.
          </p>
        ) : onTheWall.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line p-6 text-center text-ink-soft">
            No photos yet. Be the first to share one.
          </p>
        ) : (
          // Two across on a phone, so a busy wall is not one long column. A card whose
          // comments are open takes the whole row (photo-card in globals.css).
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {shown.map((photo) => {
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
                    {/* One row like Instagram's: like, comments, and save at the end. On the
                        narrowest phones Save is left to the open photo, so the row fits. */}
                    <div className="-mx-1 flex items-center">
                      <PhotoLike
                        plain
                        photoId={photo.id}
                        likes={likes.counts.get(photo.id) ?? 0}
                        liked={likes.mine.has(photo.id)}
                      />
                      {config.features.comments ? (
                        <PhotoComments
                          photoId={photo.id}
                          caption={photo.caption}
                          by={posters.get(photo.deviceId)}
                          canComment={Boolean(me)}
                          startOpen={openId === photo.id}
                          notice={openId === photo.id ? notice : undefined}
                          comments={[...comments]
                            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
                            .map((c) => ({
                              id: c.id,
                              text: c.text,
                              name: c.name,
                              when: sharedWhen(c.createdAt),
                            }))}
                        />
                      ) : null}
                      <a
                        href={`/api/photos/${photo.id}?download=1`}
                        download
                        aria-label={
                          photo.caption ? `Save the photo: ${photo.caption}` : 'Save the photo'
                        }
                        title="Save the photo"
                        className="pressable ml-auto hidden size-10 shrink-0 place-items-center min-[360px]:inline-grid rounded-full text-ink hover:bg-canvas"
                      >
                        <Icon name="download" className="size-5" />
                      </a>
                    </div>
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
