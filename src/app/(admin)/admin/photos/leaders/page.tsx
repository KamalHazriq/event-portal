import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';
import { getData } from '@/data';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { shortDepartment } from '@/lib/departments';
import { saveLeaders } from '@/modules/photos/actions';
import { PHOTO_KEYS, parseIdList, resolveLeadersTitle } from '@/modules/photos/logic';
import { photoLikes } from '@/modules/photos/social';
import { readFrozenLikes } from '@/modules/photos/top-server';
import { BulkPicker } from '@/modules/points/components/BulkPicker';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Leaders for the most liked photos' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * Who counts as a leader for "Most liked photos by our leaders" on Stage
 * control: the heads, chiefs and anyone else ticked here. Their photos are
 * the ones sent from a phone they signed in on.
 */
export default async function LeadersPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin('/admin/photos/leaders');
  const config = getEventConfig();
  if (!config.features.photoWall) notFound();
  const params = await searchParams;
  const saved = typeof params.saved === 'string' ? Number(params.saved) : null;

  const data = getData();
  const [people, leadersRaw, titleRaw, links, approved, live, frozen] = await Promise.all([
    data.attendees.list(),
    data.settings.get(PHOTO_KEYS.leaders),
    data.settings.get(PHOTO_KEYS.leadersTitle),
    data.players.links(),
    data.photos.list('approved'),
    photoLikes(null),
    readFrozenLikes(),
  ]);
  const leaders = parseIdList(leadersRaw);
  const title = resolveLeadersTitle(titleRaw);
  const counts = frozen ?? live.counts;

  // Each chosen leader's photos on the wall, and their likes.
  const devicesOf = new Map<string, Set<string>>();
  for (const l of links) {
    const set = devicesOf.get(l.attendeeId) ?? new Set<string>();
    set.add(l.deviceId);
    devicesOf.set(l.attendeeId, set);
  }
  const byId = new Map(people.map((p) => [p.id, p]));
  const rows = leaders
    .map((id) => byId.get(id))
    .filter((p) => p !== undefined)
    .map((p) => {
      const devices = devicesOf.get(p.id) ?? new Set<string>();
      const theirs = approved.filter((ph) => devices.has(ph.deviceId));
      return {
        id: p.id,
        name: p.name,
        signedIn: devices.size > 0,
        photos: theirs.length,
        likes: theirs.reduce((sum, ph) => sum + (counts.get(ph.id) ?? 0), 0),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Leaders for the most liked photos"
        icon="crown"
        sub="Tick the heads, chiefs and others whose photos have their own Top list."
      >
        Stage control → Most liked photos → Whose photos → Leaders only puts the most liked photos
        shared by these people on the big screen. A photo counts as theirs when it was sent from a
        phone they signed in on (My points).
      </AdminPageHeader>

      <p>
        <Link href="/admin/big-screen#top-photos-h" className="font-semibold text-primary">
          Back to Stage control
        </Link>
      </p>

      {saved !== null && Number.isFinite(saved) ? (
        <p role="status" className="rounded-lg border border-success bg-success/10 p-3 text-ink">
          Saved: {saved} {saved === 1 ? 'leader' : 'leaders'}.
        </p>
      ) : null}

      <section className={cardClass()} aria-labelledby="chosen-h">
        <h2 id="chosen-h" className="font-bold text-ink">
          Chosen now ({rows.length})
        </h2>
        {frozen ? (
          <p className="mt-1 text-sm text-ink-soft">Likes as they were when the points froze.</p>
        ) : null}
        {rows.length === 0 ? (
          <p className="mt-2 text-ink-soft">Nobody yet. Tick people below, then save.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-x-3 py-2">
                <span className="font-semibold text-ink">{r.name}</span>
                <span className="text-sm text-ink-soft">
                  {r.signedIn
                    ? `${r.photos} ${r.photos === 1 ? 'photo' : 'photos'} · ${r.likes} ${r.likes === 1 ? 'like' : 'likes'}`
                    : 'Phone not signed in, so their photos cannot be matched'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={cardClass()} aria-labelledby="choose-h">
        <h2 id="choose-h" className="font-bold text-ink">
          Choose the leaders
        </h2>
        <form action={saveLeaders} className="mt-3 space-y-4">
          <label className="block text-sm font-semibold text-ink">
            What the big screen calls them
            <input
              name="title"
              defaultValue={title}
              maxLength={60}
              className={fieldClass('mt-1 block w-full')}
            />
            <span className="mt-1 block text-xs font-normal text-ink-soft">
              The title reads “Top 5 Most Liked Photos by {title}”.
            </span>
          </label>
          <BulkPicker
            initial={leaders}
            people={[...people]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((a) => ({
                id: a.id,
                name: a.name,
                staffNo: a.staffNo,
                department: shortDepartment(config, a.department),
                title: a.title,
              }))}
          />
          <button type="submit" className={buttonClass('primary', 'md')}>
            Save the leaders
          </button>
        </form>
      </section>
    </div>
  );
}
