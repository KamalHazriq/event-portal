import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { PageHero } from '@/components/PageHero';
import { getEventConfig } from '@/lib/config';
import { FaceAutoRead } from '@/modules/faces/components/FaceAutoRead';
import { FaceFinder } from '@/modules/faces/components/FaceFinder';
import { faceSearchAllowed } from '@/modules/faces/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Find photos of me' };

/** Face search on the photo wall. A test feature, see faceSearchAllowed. */
export default function FindPhotosPage() {
  if (!getEventConfig().features.photoWall || !faceSearchAllowed()) notFound();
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
