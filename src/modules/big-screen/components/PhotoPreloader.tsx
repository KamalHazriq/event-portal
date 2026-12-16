'use client';

import { useEffect, useRef } from 'react';

/**
 * Loads the most liked photos in the background, one at a time, while the
 * projector shows something else, and keeps them in memory, so the reveal of
 * the most liked photos shows every photo at once. Nothing is shown.
 * One at a time, so the projector's own refresh is never held up.
 */
export function PhotoPreloader({ ids }: { ids: string[] }) {
  // Kept for as long as the page is open: the browser keeps these decoded.
  const kept = useRef(new Map<string, HTMLImageElement>());
  const key = ids.join(',');

  useEffect(() => {
    let cancelled = false;
    const todo = key ? key.split(',').filter((id) => !kept.current.has(id)) : [];
    (async () => {
      for (const id of todo) {
        if (cancelled) return;
        // Downloaded, not decoded: the browser keeps the file, so it shows at once,
        // without holding dozens of full-size pictures open in memory.
        const image = new Image();
        kept.current.set(id, image);
        await new Promise<void>((resolve) => {
          // A photo that cannot load is left; the next one still loads.
          image.onload = image.onerror = () => resolve();
          image.src = `/api/photos/${id}`;
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key]);

  return null;
}
