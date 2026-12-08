import type { ReactNode } from 'react';

import { getEventConfig } from '@/lib/config';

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
      <svg
        aria-hidden="true"
        viewBox="0 0 800 120"
        preserveAspectRatio="xMaxYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <path
          d="M0 105 C 200 80, 420 130, 800 70"
          fill="none"
          stroke="#F2C14E"
          strokeOpacity=".25"
        />
        <g stroke="#9CC3FF" strokeOpacity=".18">
          <line x1="560" y1="25" x2="650" y2="70" />
          <line x1="650" y1="70" x2="740" y2="20" />
          <line x1="740" y1="20" x2="790" y2="90" />
        </g>
        <path d="M560 25 L650 70 L740 20 L790 90" className="hero-pulse" fill="none" />
        <g fill="#F7D57A">
          <circle cx="650" cy="70" r="3.5" />
          <circle cx="740" cy="20" r="2.5" />
          <circle cx="790" cy="90" r="2.5" />
        </g>
      </svg>
      <div className="relative">
        {children ? <HintToggle heading={heading}>{children}</HintToggle> : heading}
      </div>
    </header>
  );
}
