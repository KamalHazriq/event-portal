import type { Metadata } from 'next';
import Link from 'next/link';

import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { buttonClass, cardClass } from '@/components/ui/classes';
import { requireAdmin } from '@/lib/admin-guard';
import { FaceIndexer } from '@/modules/faces/components/FaceIndexer';
import { faceSearchAllowed, faceStatus } from '@/modules/faces/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Face search' };

/** Face search on the photo wall: read the faces in, or delete them. */
export default async function FaceSearchPage() {
  await requireAdmin('/admin/faces');
  const allowed = faceSearchAllowed();
  return (
    <div className="space-y-6">
      <AdminPageHeader title="Face search">
        Only the secretariat can use it: participants do not see it. Faces are sensitive personal
        data, so delete the face data when it is no longer needed.
      </AdminPageHeader>
      {allowed ? (
        <section className={cardClass('space-y-4 p-4')}>
          <Link href="/photos/find" prefetch={false} className={buttonClass('primary')}>
            Find photos of me
          </Link>
          <FaceIndexer initial={await faceStatus()} />
        </section>
      ) : (
        <p className={cardClass('p-4 text-ink')}>
          Face search is switched off on this portal. It only runs on a test copy started with
          ALLOW_FACE_SEARCH=true. See docs/FACE-SEARCH.md.
        </p>
      )}
    </div>
  );
}
