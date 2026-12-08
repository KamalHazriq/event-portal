import type { ReactNode } from 'react';

import { getEventConfig } from '@/lib/config';

import { NetworkArt } from '../NetworkArt';
import { HintToggle } from './HintToggle';

/**
 * The top of each secretariat page: a blue band, the title in gold, and the
 * explanation behind a "?" (children). Matches the attendee pages.
 */
export function AdminPageHeader({ title, children }: { title: ReactNode; children?: ReactNode }) {
  const { branding } = getEventConfig();
  const heading = (
    <h1 className="gold-shine bg-clip-text text-2xl font-extrabold leading-tight text-transparent sm:text-3xl">
      {title}
    </h1>
  );
  return (
    <header
      data-theme="dark"
      className="admin-hero relative overflow-hidden rounded-2xl px-5 py-5 text-ink sm:px-6"
      style={{
        backgroundColor: branding.brand.navy,
        backgroundImage: `radial-gradient(70% 140% at 100% 0%, color-mix(in srgb, ${branding.brand.primary} 60%, transparent) 0%, transparent 62%)`,
      }}
    >
      <NetworkArt />
      <div className="relative">
        {children ? <HintToggle heading={heading}>{children}</HintToggle> : heading}
      </div>
    </header>
  );
}
