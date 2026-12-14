'use client';

import { useEffect } from 'react';

/**
 * Scrolls straight to a day's heading when the page opens, unless the link
 * already points somewhere (#a-speaker). No smooth scroll: it is instant,
 * so a slow phone does not jank.
 */
export function JumpToDay({ id }: { id: string }) {
  useEffect(() => {
    if (window.location.hash) return;
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, [id]);
  return null;
}
