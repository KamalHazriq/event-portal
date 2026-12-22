import { PhotoOpen } from '@/modules/photos/components/PhotoOpen';
import type { Metadata } from 'next';
import Link from 'next/link';

import { DownloadAllParts } from '@/modules/photos/components/DownloadAllParts';
import { SavePhotosToFolder } from '@/modules/photos/components/SavePhotosToFolder';
import { notFound } from 'next/navigation';

import { AutoRefresh } from '@/components/AutoRefresh';
import { getData } from '@/data';
import type { PhotoStatus } from '@/data/types';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import {
  approveAllWaiting,
  reviewPhoto,
  setPhotoDay,
  setPhotoLayout,
  setPhotoModeration,
  setPhotoNames,
  showSlideshow,
} from '@/modules/photos/actions';
import {
  moderationOn,
  PHOTO_KEYS,
  PHOTO_LAYOUT_INFO,
  PHOTO_LAYOUTS,
  photoDayOf,
  photoDayOptions,
  photoNamesShown,
  resolvePhotoDay,
  resolvePhotoLayout,
  folderPhotos,
  zipParts,
} from '@/modules/photos/logic';
import { wallClockInZone } from '@/lib/time';
import { localClock, localDateTime } from '@/modules/reports/logic';
import { SCREEN_KEYS } from '@/modules/big-screen/logic';
import { buttonClass, cardClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { FoldCard } from '@/components/admin/FoldCard';
import { eventIsOver } from '@/lib/event-over';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Photo wall' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const TABS: { id: PhotoStatus; label: string }[] = [
  { id: 'pending', label: 'Waiting' },
  { id: 'approved', label: 'On the wall' },
  { id: 'rejected', label: 'Rejected' },
];

export default async function PhotosAdminPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin('/admin/photos');
  const config = getEventConfig();
  if (!config.features.photoWall) notFound();

  const params = await searchParams;
  const over = eventIsOver();

  const data = getData();
  const [
    everyPhoto,
    moderationSetting,
    layoutSetting,
    daySetting,
    screenView,
    links,
    people,
    namesSetting,
  ] = await Promise.all([
    data.photos.list(),
    data.settings.get(PHOTO_KEYS.moderation),
    data.settings.get(PHOTO_KEYS.layout),
    data.settings.get(PHOTO_KEYS.day),
    data.settings.get(SCREEN_KEYS.view),
    data.players.links(),
    data.attendees.list(),
    data.settings.get(PHOTO_KEYS.names),
  ]);
  // After the event it opens on the wall itself, unless a photo still waits.
  const usual: PhotoStatus =
    over && !everyPhoto.some((p) => p.status === 'pending') ? 'approved' : 'pending';
  const status: PhotoStatus = TABS.find((t) => t.id === params.status)?.id ?? usual;
  // Who sent each photo: the person that phone signed in as on My points, if any.
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const senderOf = new Map(links.map((l) => [l.deviceId, nameOf.get(l.attendeeId) ?? '']));
  const onScreen = screenView === 'photos';
  // Day 0 is anything sent before the first event day.
  const dayOptions = photoDayOptions(config.days);
  const day = resolvePhotoDay(typeof params.day === 'string' ? params.day : null, config.days);
  const screenDay = resolvePhotoDay(daySetting, config.days);
  const dayOf = (createdAt: string | Date) =>
    photoDayOf(wallClockInZone(config.event.timezone, new Date(createdAt)).date, config.days);
  const dayCounts = new Map<string, number>();
  for (const p of everyPhoto) {
    if (p.status !== 'approved') continue;
    const id = dayOf(p.createdAt);
    dayCounts.set(id, (dayCounts.get(id) ?? 0) + 1);
  }
  const all = day === 'all' ? everyPhoto : everyPhoto.filter((p) => dayOf(p.createdAt) === day);
  const dayLabel = dayOptions.find((o) => o.id === day)?.label ?? 'All days';
  const dayQuery = day === 'all' ? '' : `&day=${day}`;
  const moderated = moderationOn(moderationSetting);
  const photoNames = photoNamesShown(namesSetting);
  const layout = resolvePhotoLayout(layoutSetting);
  const counts = Object.fromEntries(
    TABS.map((t) => [t.id, all.filter((p) => p.status === t.id).length]),
  );
  const shown = all.filter((p) => p.status === status);
  const onTheDay = day === 'all' ? (counts.approved ?? 0) : (dayCounts.get(day) ?? 0);
  const parts = zipParts(onTheDay);

  const downloads = (
    <section className={cardClass('p-5')} aria-labelledby="photo-days">
      <h2 id="photo-days" className="text-lg font-bold text-ink">
        Download {day === 'all' ? 'the photos' : `the ${dayLabel} photos`}
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        Pick a day, here and for the list below. Day 0 is anything sent before Day 1.
      </p>
      <nav className="mt-3 flex flex-wrap gap-2" aria-label="Photos by day">
        {dayOptions.map((option) => (
          <Link
            key={option.id}
            href={`/admin/photos?status=${status}${option.id === 'all' ? '' : `&day=${option.id}`}`}
            aria-current={option.id === day ? 'true' : undefined}
            className={[
              'inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold no-underline',
              option.id === day
                ? 'border-primary bg-primary text-on-primary'
                : 'border-line bg-surface text-ink',
            ].join(' ')}
          >
            {option.label}
            {option.id === 'all' ? '' : ` (${dayCounts.get(option.id) ?? 0})`}
          </Link>
        ))}
      </nav>
      {onTheDay > 0 ? (
        <>
          <SavePhotosToFolder
            photos={folderPhotos(
              everyPhoto,
              (at) => localDateTime(at, config.event.timezone),
              (p) => day === 'all' || dayOf(p.createdAt) === day,
            )}
          />
          <details>
            <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold text-primary">
              Other ways: zip files (any browser)
            </summary>
            {/* A file download, so a plain link: next/link would try to navigate. */}
            <a
              href={`/api/photos/zip${day === 'all' ? '' : `?day=${day}`}`}
              download
              className={buttonClass('secondary', 'md')}
            >
              One zip of {onTheDay === 1 ? 'the photo' : `all ${onTheDay} photos`}
            </a>
            {parts.length > 0 ? (
              // Big downloads can be cut off on the way; parts of 8 photos always come through.
              <div className="mt-3">
                <p className="text-sm text-ink-soft">
                  If that zip will not open, download it in parts: all at once, or one by one.
                </p>
                <DownloadAllParts
                  parts={parts.map((p) => ({
                    href: `/api/photos/zip?part=${p.part}${day === 'all' ? '' : `&day=${day}`}`,
                    name: `photos${day === 'all' ? '' : `-${day}`}-part-${p.part}.zip`,
                  }))}
                />
                <ul className="mt-2 flex flex-wrap gap-2">
                  {parts.map((p) => (
                    <li key={p.part}>
                      <a
                        href={`/api/photos/zip?part=${p.part}${day === 'all' ? '' : `&day=${day}`}`}
                        download
                        className={buttonClass('secondary', 'sm')}
                      >
                        Part {p.part} (photos {p.from} to {p.to})
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </details>
        </>
      ) : (
        <p className="mt-3 text-sm text-ink-soft">No approved photos to download here.</p>
      )}
    </section>
  );

  return (
    <div className="space-y-5">
      {/* New photos arrive while the desk is watching this page. */}
      <AutoRefresh intervalMs={20_000} enabled={status === 'pending'} />

      <AdminPageHeader title="Photo wall">
        {moderated
          ? 'Every photo waits here until someone approves it. Approved photos play on the big screen.'
          : 'Approval is off: new photos go straight onto the big screen. Hide one by rejecting it.'}{' '}
        Attendees share them at{' '}
        <Link href="/photos" className="font-semibold text-primary">
          /photos
        </Link>
        , as many as they like.
      </AdminPageHeader>

      {over ? downloads : null}

      <div className="flex flex-wrap items-center gap-2">
        {TABS.map((tab) => (
          <Link
            key={tab.id}
            href={`/admin/photos?status=${tab.id}${dayQuery}`}
            aria-current={tab.id === status ? 'page' : undefined}
            className={[
              'inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-semibold no-underline',
              tab.id === status
                ? 'border-primary bg-primary text-on-primary'
                : 'border-line bg-surface text-ink',
            ].join(' ')}
          >
            {tab.label} ({counts[tab.id]})
          </Link>
        ))}
        {status === 'pending' && shown.length > 1 ? (
          <form action={approveAllWaiting} className="sm:ml-auto">
            <button type="submit" className={buttonClass('secondary', 'sm')}>
              Approve all {shown.length}
            </button>
          </form>
        ) : null}
      </div>

      {shown.length === 0 ? (
        <p className={cardClass('text-ink-soft')}>
          {status === 'pending'
            ? 'Nothing waiting. New photos appear here by themselves.'
            : 'Nothing here.'}
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((photo) => (
            <li key={photo.id} className="overflow-hidden rounded-xl border border-line bg-surface">
              <PhotoOpen
                photoId={photo.id}
                caption={photo.caption}
                by={senderOf.get(photo.deviceId) || undefined}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/photos/${photo.id}?size=thumb`}
                  alt={photo.caption || 'A shared photo'}
                  loading="lazy"
                  className="aspect-[4/3] w-full bg-muted object-cover"
                />
              </PhotoOpen>
              <div className="p-2">
                <p className="truncate text-sm font-semibold text-ink">
                  {photo.caption || 'No caption'}
                </p>
                <p className="truncate text-xs text-ink">
                  From {senderOf.get(photo.deviceId) || 'a phone not signed in on My points'}
                </p>
                <p className="text-xs text-ink-soft">
                  {localClock(photo.createdAt, config.event.timezone)},{' '}
                  {Math.round(photo.sizeBytes / 1024)} KB
                </p>
                <div className="mt-2 flex gap-1">
                  {photo.status !== 'approved' ? (
                    <form action={reviewPhoto} className="flex flex-1">
                      <input type="hidden" name="id" value={photo.id} />
                      <input type="hidden" name="decision" value="approved" />
                      <button type="submit" className={buttonClass('primary', 'sm', 'flex-1 px-2')}>
                        Approve
                      </button>
                    </form>
                  ) : null}
                  {photo.status !== 'rejected' ? (
                    <form action={reviewPhoto} className="flex flex-1">
                      <input type="hidden" name="id" value={photo.id} />
                      <input type="hidden" name="decision" value="rejected" />
                      <button
                        type="submit"
                        className={buttonClass('secondary', 'sm', 'flex-1 px-2')}
                      >
                        {photo.status === 'approved' ? 'Remove from the wall' : 'Reject'}
                      </button>
                    </form>
                  ) : (
                    // Deleting cannot be undone, so it asks first, in red.
                    <details className="flex-1">
                      <summary
                        className={buttonClass(
                          'secondary',
                          'sm',
                          'flex flex-1 cursor-pointer list-none px-2',
                        )}
                      >
                        Delete
                      </summary>
                      <form action={reviewPhoto} className="mt-1">
                        <input type="hidden" name="id" value={photo.id} />
                        <input type="hidden" name="decision" value="delete" />
                        <button
                          type="submit"
                          className={buttonClass('danger', 'sm', 'w-full px-2')}
                        >
                          Yes, delete for good
                        </button>
                      </form>
                    </details>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {over ? null : downloads}

      <FoldCard
        title="Photo wall settings"
        note={[
          `Approval ${moderated ? 'on' : 'off'}`,
          `Names ${photoNames ? 'shown' : 'hidden'}`,
          `Big screen: ${PHOTO_LAYOUT_INFO[layout].title}`,
        ].join(' · ')}
        open={!over}
        className="space-y-3"
      >
        <form
          action={setPhotoModeration}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4 ${
            moderated ? 'border-line' : 'border-warning bg-warning/10'
          }`}
        >
          <input type="hidden" name="mode" value={moderated ? 'off' : 'on'} />
          <p className="text-ink">
            <span className="font-bold">Approval first: {moderated ? 'on' : 'off'}.</span>{' '}
            <span className="text-ink-soft">
              {moderated
                ? 'Turn it off to let photos go straight up, for example at dinner.'
                : 'Turn it on again to check each photo before the room sees it.'}
            </span>
          </p>
          <button type="submit" className={buttonClass('secondary', 'md')}>
            {moderated ? 'Turn approval off' : 'Turn approval on'}
          </button>
        </form>

        <form
          action={setPhotoNames}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line p-4"
        >
          <input type="hidden" name="names" value={photoNames ? 'off' : 'on'} />
          <p className="text-ink">
            <span className="font-bold">
              Names of who shared: {photoNames ? 'shown' : 'hidden'}.
            </span>{' '}
            <span className="text-ink-soft">
              {photoNames
                ? 'Everyone sees them on the wall, the open photo and the big screen.'
                : 'Only this page shows them. Show them on phones and the big screen too.'}
            </span>
          </p>
          <button type="submit" className={buttonClass('secondary', 'md')}>
            {photoNames ? 'Hide the names' : 'Show the names'}
          </button>
        </form>

        <div className="rounded-lg border border-line p-4">
          <h3 className="font-bold text-ink">On the big screen</h3>
          <p className="mt-1 text-sm text-ink-soft">
            Choose how the photos are laid out. A new photo always pops up large for a few seconds
            first, then joins the wall.
          </p>
          <div
            className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"
            role="group"
            aria-label="Photo layout"
          >
            {PHOTO_LAYOUTS.map((option) => (
              <form key={option} action={setPhotoLayout}>
                <input type="hidden" name="layout" value={option} />
                <button
                  type="submit"
                  aria-pressed={option === layout}
                  title={PHOTO_LAYOUT_INFO[option].description}
                  className={`min-h-11 w-full rounded-lg border px-2 text-sm font-semibold ${
                    option === layout
                      ? 'border-primary bg-primary/15 text-ink'
                      : 'border-line text-ink-soft hover:text-ink'
                  }`}
                >
                  {PHOTO_LAYOUT_INFO[option].title}
                </button>
              </form>
            ))}
          </div>
          {onScreen ? (
            <p
              className="mt-3 flex min-h-11 items-center gap-2 font-semibold text-ink"
              role="status"
            >
              <span aria-hidden="true" className="size-2.5 rounded-full bg-live" />
              The photo wall is on the big screen now.
            </p>
          ) : (
            <form action={showSlideshow} className="mt-3">
              <button type="submit" className={buttonClass('primary', 'md')}>
                Show the photo wall now
              </button>
            </form>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-ink-soft">
              Big screen shows:{' '}
              <span className="font-semibold text-ink">
                {dayOptions.find((o) => o.id === screenDay)?.label ?? 'All days'}
              </span>
            </span>
            {screenDay !== day ? (
              <form action={setPhotoDay}>
                <input type="hidden" name="day" value={day} />
                <button type="submit" className={buttonClass('secondary', 'sm')}>
                  Show {dayLabel.toLowerCase() === 'all days' ? 'all days' : dayLabel} on the big
                  screen
                </button>
              </form>
            ) : null}
          </div>
        </div>
      </FoldCard>
    </div>
  );
}
