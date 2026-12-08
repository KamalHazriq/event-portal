import type { ReactNode } from 'react';

import { getEventConfig } from '@/lib/config';

import { Icon, type IconName } from './icons';

/**
 * The top of each attendee page: a slim blue band edge to edge, the title in
 * gold, and the same moving network lines as Home. On a laptop with no
 * banner above, it runs up under the floating bar, like the Home hero.
 */
export function PageHero({
  title,
  eyebrow,
  sub,
  icon,
  top,
  children,
}: {
  title: string;
  /** Shown above the title: a back link, badges. */
  top?: ReactNode;
  eyebrow?: string;
  sub?: ReactNode;
  icon?: IconName;
  children?: ReactNode;
}) {
  const { branding } = getEventConfig();
  return (
    <section
      data-theme="dark"
      className="page-hero hero-bleed relative -mt-8 ml-[calc(50%-50vw)] w-screen overflow-hidden text-ink lg:-mt-12"
      style={{
        backgroundColor: branding.brand.navy,
        backgroundImage: `radial-gradient(80% 120% at 100% 0%, color-mix(in srgb, ${branding.brand.primary} 65%, transparent) 0%, transparent 62%), radial-gradient(60% 90% at 0% 100%, rgba(226,169,59,.16) 0%, transparent 60%)`,
      }}
    >
      <span aria-hidden="true" className="blue-band-glow" />
      <PageHeroArt />
      <div className="relative mx-auto w-full max-w-3xl px-6 py-7 sm:py-9 lg:max-w-6xl lg:py-10">
        {top ? <div className="mb-3">{top}</div> : null}
        {eyebrow ? (
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#F7D57A]/85">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="hero-rise mt-1 flex items-center gap-3 text-2xl font-extrabold leading-tight sm:text-3xl">
          {icon ? (
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#F7D57A]/35 bg-white/[.07] text-[#F7D57A] sm:size-11"
            >
              <Icon name={icon} className="size-5 sm:size-6" />
            </span>
          ) : null}
          <span className="gold-shine bg-clip-text text-transparent">{title}</span>
        </h1>
        {sub ? <p className="mt-2 max-w-2xl text-sm text-white/80 sm:text-base">{sub}</p> : null}
        {children ? <div className="mt-4">{children}</div> : null}
      </div>
    </section>
  );
}

/** A few network lines and gold nodes on the right, a pulse running along them. */
function PageHeroArt() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 220"
      preserveAspectRatio="xMaxYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <path
        d="M0 190 C 300 150, 620 230, 940 170 S 1300 110, 1440 140"
        fill="none"
        stroke="#F2C14E"
        strokeOpacity=".25"
        strokeWidth="1.2"
      />
      <g stroke="#9CC3FF" strokeOpacity=".2" strokeWidth="1">
        <line x1="980" y1="40" x2="1120" y2="110" />
        <line x1="1120" y1="110" x2="1260" y2="35" />
        <line x1="1260" y1="35" x2="1410" y2="95" />
        <line x1="1120" y1="110" x2="1230" y2="180" />
        <line x1="1230" y1="180" x2="1410" y2="95" />
      </g>
      <path d="M980 40 L1120 110 L1230 180 L1410 95" className="hero-pulse" fill="none" />
      <g fill="#F7D57A">
        <circle cx="980" cy="40" r="2.5" fillOpacity=".7" />
        <circle cx="1120" cy="110" r="4" />
        <circle cx="1260" cy="35" r="3" />
        <circle cx="1410" cy="95" r="3" />
        <circle cx="1230" cy="180" r="3.5" />
      </g>
      <circle
        cx="1120"
        cy="110"
        r="12"
        fill="none"
        stroke="#F2C14E"
        strokeOpacity=".45"
        className="hero-ring"
      />
    </svg>
  );
}
