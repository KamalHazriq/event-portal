'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Icon } from '@/components/icons';

/**
 * Light or dark, for this phone. Kept in a cookie for a year, so the server
 * draws the next page in the same theme with no flash.
 */
export function ThemeSwitch({
  theme,
  className = '',
  floating = false,
}: {
  theme: 'light' | 'dark';
  className?: string;
  /** Phones: a round icon button floating at the top right of the page. */
  floating?: boolean;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState(theme);
  const next = current === 'dark' ? 'light' : 'dark';

  function toggle() {
    document.cookie = `ep_theme=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.dataset.theme = next;
    setCurrent(next);
    // The logo marks follow the theme, and they are drawn on the server.
    router.refresh();
  }

  if (floating) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label={`Switch to ${next} mode`}
        className={`pressable fixed right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-50 grid size-11 place-items-center rounded-full border border-white/25 bg-black/35 text-white shadow-lg backdrop-blur-md ${className}`}
      >
        <Icon name={next === 'light' ? 'sun' : 'moon'} className="size-5" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${next} mode`}
      className={`pressable inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-3.5 text-sm font-semibold text-ink ${className}`}
    >
      <Icon name={next === 'light' ? 'sun' : 'moon'} className="size-4" />
      {next === 'light' ? 'Light mode' : 'Dark mode'}
    </button>
  );
}
