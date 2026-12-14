'use client';

import { useEffect } from 'react';

/**
 * Lets the person at the projector laptop scroll one list from anywhere on
 * the page: the mouse wheel over any part of the screen, or the arrow keys,
 * Page Up and Page Down, Space, Home and End, with no click first. In full
 * screen the pointer is often outside the list, and nothing else scrolls.
 */
export function ScrollAnywhere({ targetId }: { targetId: string }) {
  useEffect(() => {
    const list = () => document.getElementById(targetId);

    const onWheel = (event: WheelEvent) => {
      const el = list();
      // Over the list itself the browser already scrolls it.
      if (!el || el.contains(event.target as Node)) return;
      el.scrollBy({ top: event.deltaY });
    };

    const onKey = (event: KeyboardEvent) => {
      const el = list();
      if (!el || event.altKey || event.ctrlKey || event.metaKey) return;
      // The list scrolls itself when it has focus.
      if (document.activeElement === el) return;
      const page = el.clientHeight * 0.8;
      const step: Record<string, number> = {
        ArrowDown: 80,
        ArrowUp: -80,
        PageDown: page,
        PageUp: -page,
        ' ': event.shiftKey ? -page : page,
        Home: -el.scrollHeight,
        End: el.scrollHeight,
      };
      const by = step[event.key];
      if (by === undefined) return;
      event.preventDefault();
      el.scrollBy({ top: by, behavior: 'smooth' });
    };

    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
    };
  }, [targetId]);

  return null;
}
