'use client';

import { useEffect } from 'react';

/**
 * Arriving with #comment-write (the Home page's "Write a comment" button)
 * scrolls to the comment box and puts the cursor in it.
 */
export function FocusOnHash({ hash, target }: { hash: string; target: string }) {
  useEffect(() => {
    const go = () => {
      if (window.location.hash.slice(1) !== hash) return;
      const box = document.getElementById(target);
      box?.scrollIntoView({ block: 'center' });
      box?.focus({ preventScroll: true });
    };
    go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, [hash, target]);
  return null;
}
