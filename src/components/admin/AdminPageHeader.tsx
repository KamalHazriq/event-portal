import type { ReactNode } from 'react';

import { getEventConfig } from '@/lib/config';

import { ADMIN_PAGES } from '../admin-pages';
import { Icon, type IconName } from '../icons';
import { NetworkArt } from '../NetworkArt';
import { HintToggle } from './HintToggle';

/**
 * The top of each secretariat page, the same as the attendee pages: a blue
 * band, an icon in a gold box, the title in gold and one short line saying
 * what the page is for. The longer explanation sits behind a "?" (children).
 *
 * The icon and the line come from the menu (admin-pages.ts) by the page's
 * title, so every page matches the menu without repeating itself.
 */
export function AdminPageHeader({
  title,
  icon,
  sub,
  children,
}: {
  title: ReactNode;
  icon?: IconName;
  /** One short line under the title. Defaults to the menu's description. */
  sub?: ReactNode;
  children?: ReactNode;
}) {
  const { branding } = getEventConfig();
  const page =
    typeof title === 'string'
      ? ADMIN_PAGES.find((p) => p.title.toLowerCase() === title.toLowerCase())
      : undefined;
  const iconName = icon ?? page?.icon;
  const line = sub ?? page?.description;
  const subLine = line ? (
    <p className="mt-2 max-w-3xl text-sm text-white/80 sm:text-base">{line}</p>
  ) : null;
  const heading = (
    <h1 className="flex min-w-0 items-center gap-2.5 text-[1.35rem] min-[400px]:text-2xl sm:gap-3 font-extrabold leading-tight sm:text-3xl">
      {iconName ? (
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#F7D57A]/35 bg-white/[.07] text-[#F7D57A] sm:size-11"
        >
          <Icon name={iconName} className="size-5 sm:size-6" />
        </span>
      ) : null}
      <span className="gold-shine min-w-0 bg-clip-text text-transparent">{title}</span>
    </h1>
  );
  return (
    <header
      data-theme="dark"
      className="admin-hero relative overflow-hidden rounded-2xl px-4 py-5 text-ink sm:px-6"
      style={{
        backgroundColor: branding.brand.navy,
        backgroundImage: `radial-gradient(70% 140% at 100% 0%, color-mix(in srgb, ${branding.brand.primary} 60%, transparent) 0%, transparent 62%), radial-gradient(60% 90% at 0% 100%, rgba(226,169,59,.14) 0%, transparent 60%)`,
      }}
    >
      <NetworkArt />
      <div className="relative">
        {children ? (
          <HintToggle heading={heading} sub={subLine}>
            {children}
          </HintToggle>
        ) : (
          <>
            {heading}
            {subLine}
          </>
        )}
      </div>
    </header>
  );
}
