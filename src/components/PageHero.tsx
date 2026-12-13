import type { ReactNode } from 'react';

import { getEventConfig } from '@/lib/config';

import { Icon, type IconName } from './icons';
import { NetworkArt } from './NetworkArt';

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
  aside,
  children,
}: {
  title: string;
  /** Shown above the title: a back link, badges. */
  top?: ReactNode;
  eyebrow?: string;
  sub?: ReactNode;
  icon?: IconName;
  /** A small action on the right of the title, such as "Meet the speakers". */
  aside?: ReactNode;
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
      <NetworkArt className="art-clear-words" />
      <div className="relative mx-auto w-full max-w-3xl px-6 py-7 sm:py-9 lg:max-w-6xl lg:py-10">
        {top ? <div className="mb-3">{top}</div> : null}
        {eyebrow ? (
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#F7D57A]/85">
            {eyebrow}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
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
          {aside ? <div className="ml-auto mt-1 shrink-0">{aside}</div> : null}
        </div>
        {sub ? <p className="mt-2 max-w-2xl text-sm text-white/80 sm:text-base">{sub}</p> : null}
        {children ? <div className="mt-4">{children}</div> : null}
      </div>
    </section>
  );
}
