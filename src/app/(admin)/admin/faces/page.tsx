import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { cardClass } from '@/components/ui/classes';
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
        People take a selfie and see the wall photos they are in. Faces are sensitive personal data:
        tell people about it, and delete the face data when it is no longer needed.
      </AdminPageHeader>
      {allowed ? (
        <section className={cardClass('p-4')}>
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
