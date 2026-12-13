'use client';

import { useEffect, useState, type ReactNode } from 'react';

import { Icon, type IconName } from '@/components/icons';

export type InfoTab = { id: string; heading: string; icon: IconName; panel: ReactNode };

/**
 * Venue Info's categories as tabs: one shows at a time, so the page stays
 * short. A link to /info#info-<id> (like Contact Us in the footer) opens
 * that tab; the arrow keys move between tabs.
 */
export function InfoTabs({ tabs }: { tabs: InfoTab[] }) {
  const [active, setActive] = useState(tabs[0]?.id ?? '');

  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.replace(/^#info-/, '');
      if (!tabs.some((t) => t.id === id)) return;
      setActive(id);
      // Bring the tabs into view, as the footer's Contact us link expects.
      requestAnimationFrame(() =>
        document.getElementById(`info-${id}`)?.scrollIntoView({ block: 'start' }),
      );
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, [tabs]);

  const choose = (id: string) => {
    setActive(id);
    // Slide the row so the chosen tab, and the ones beside it, are in view.
    document
      .getElementById(`tab-${id}`)
      ?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    // Keep the address in step, without a jump, so the tab can be shared.
    window.history.replaceState(null, '', `#info-${id}`);
  };

  const onKey = (e: React.KeyboardEvent, index: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs[(index + step + tabs.length) % tabs.length]!;
    choose(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };

  return (
    <div>
      <div
        role="tablist"
        aria-label="Venue Info"
        className="sticky top-0 z-30 -mx-6 flex gap-2 overflow-x-auto bg-canvas/90 py-2 pl-6 pr-20 backdrop-blur [scrollbar-width:none] sm:flex-wrap sm:overflow-visible sm:pr-6 lg:top-[var(--float-header-h)]"
      >
        {tabs.map((t, i) => {
          const on = t.id === active;
          return (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`info-${t.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => choose(t.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={`pressable inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-4 text-sm font-semibold ${
                on ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-ink'
              }`}
            >
              <Icon name={t.icon} className="size-4" />
              {t.heading}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div
          key={t.id}
          id={`info-${t.id}`}
          role="tabpanel"
          aria-labelledby={`tab-${t.id}`}
          hidden={t.id !== active}
          className="mt-5 scroll-mt-20 lg:scroll-mt-32"
        >
          {t.panel}
        </div>
      ))}
    </div>
  );
}
