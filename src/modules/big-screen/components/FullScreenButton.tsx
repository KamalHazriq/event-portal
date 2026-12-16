'use client';

import { useEffect, useState } from 'react';

import { unlockSound } from '@/modules/lucky-draw/sound';

type FullscreenDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type FullscreenEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

function fullscreenNow(): boolean {
  const doc = document as FullscreenDoc;
  return Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

/**
 * Puts the reveal page full screen, with no browser bars, on the iPad. The
 * tap also turns the sound on. Hidden where the browser cannot go full screen.
 */
export function FullScreenButton() {
  const [supported, setSupported] = useState(false);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const el = document.documentElement as FullscreenEl;
    // Known only in the browser, after the first paint.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(Boolean(el.requestFullscreen ?? el.webkitRequestFullscreen));
    const update = () => setOn(fullscreenNow());
    document.addEventListener('fullscreenchange', update);
    document.addEventListener('webkitfullscreenchange', update);
    return () => {
      document.removeEventListener('fullscreenchange', update);
      document.removeEventListener('webkitfullscreenchange', update);
    };
  }, []);

  if (!supported) return null;

  const toggle = async () => {
    unlockSound();
    const doc = document as FullscreenDoc;
    const el = document.documentElement as FullscreenEl;
    try {
      if (fullscreenNow()) {
        await (doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.());
      } else {
        await (el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.());
      }
    } catch {
      // Refused by the browser: the page works the same in a normal window.
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      className="absolute top-4 right-4 z-10 min-h-11 rounded-lg border border-line bg-surface/80 px-4 text-sm font-semibold text-ink"
    >
      {on ? 'Exit full screen' : 'Full screen'}
    </button>
  );
}
