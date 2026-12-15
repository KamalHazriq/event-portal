'use client';

import Link, { useLinkStatus } from 'next/link';

import { prefetchFor } from '@/lib/prefetch';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { Icon, type IconName } from './icons';

export type TabItem = { href: string; label: string; icon: IconName };

/**
 * On a phone, the main pages as a bar along the bottom, all in reach of a
 * thumb and none hidden off the side of the screen. Hidden from a laptop up,
 * where the menu in the header has room.
 */
/**
 * How long a tap may take to open its page before the phone is sent there
 * directly. Some Xiaomi and Samsung browsers sometimes left a tap doing
 * nothing (15 Dec); a plain page load always works.
 */
const FALLBACK_MS = 4000;

export function BottomTabs({ items }: { items: TabItem[] }) {
  const pathname = usePathname();
  const fallback = useRef<number | null>(null);

  // The page changed, so the tap worked: no need to step in.
  useEffect(() => {
    if (fallback.current !== null) window.clearTimeout(fallback.current);
    fallback.current = null;
  }, [pathname]);
  useEffect(
    () => () => {
      if (fallback.current !== null) window.clearTimeout(fallback.current);
    },
    [],
  );

  const watch = (href: string) => {
    if (fallback.current !== null) window.clearTimeout(fallback.current);
    fallback.current = window.setTimeout(() => {
      fallback.current = null;
      const there =
        href === '/' ? window.location.pathname === '/' : window.location.pathname.startsWith(href);
      if (!there) window.location.assign(href);
    }, FALLBACK_MS);
  };

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
    >
      <ul
        className="grid"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const active = isActive(item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                prefetch={prefetchFor(item.href)}
                aria-current={active ? 'page' : undefined}
                onClick={(event) => {
                  // A new tab or window is the browser's own business.
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  if (!active) watch(item.href);
                }}
                className={`relative flex h-full min-h-14 select-none active:bg-ink/5 flex-col items-center justify-center gap-0.5 px-1 text-label font-semibold no-underline ${
                  active ? 'text-primary' : 'text-ink-soft hover:text-ink'
                }`}
              >
                <Icon name={item.icon} className="size-5" />
                <span className="line-clamp-2 max-w-full text-center leading-tight">
                  {item.label}
                </span>
                <TabDot active={active} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * A small gold dot under the page you are on. It shows straight away on the
 * tab just tapped, while that page is still loading, so a tap never looks
 * as if it did nothing.
 */
function TabDot({ active }: { active: boolean }) {
  const { pending } = useLinkStatus();
  const on = active || pending;
  return (
    <span
      aria-hidden="true"
      className={`tab-dot absolute bottom-1 size-1.5 rounded-full bg-[#E2A93B] ${on ? 'opacity-100' : 'scale-0 opacity-0'} ${pending ? 'animate-pulse' : ''}`}
    />
  );
}
