import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { PageHero } from '@/components/PageHero';
import { getEventConfig } from '@/lib/config';
import { FaceAutoRead } from '@/modules/faces/components/FaceAutoRead';
import { FaceFinder } from '@/modules/faces/components/FaceFinder';
import { canSearchFaces } from '@/modules/faces/access';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Find photos of me' };

/** Face search on the photo wall. For the secretariat only, see canSearchFaces. */
export default async function FindPhotosPage() {
  if (!getEventConfig().features.photoWall || !(await canSearchFaces())) notFound();
  return (
    <div className="space-y-5 pb-2">
      <PageHero title="Find photos of me" icon="image" />
      <p>
        <Link href="/photos" className="font-semibold text-ink underline">
          Back to the photo wall
        </Link>
      </p>
      <FaceAutoRead />
      <FaceFinder />
    </div>
  );
}
