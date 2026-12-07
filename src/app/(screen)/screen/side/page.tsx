import type { Metadata } from 'next';

import { renderScreen } from '@/modules/big-screen/render';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Side TV' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * Open this on the TV beside the stage and leave it. It rotates through the
 * views chosen under Stage control → Side TV (mostly the photo wall), or
 * holds one, whatever the projector is showing.
 */
export default async function SideTvPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  return renderScreen({ view: null, side: true, returnTo: '/screen/side', nowParam: params.now });
}
