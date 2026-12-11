'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { SPLASH_SEEN, splashAllowedOn } from '@/lib/look';

/** How long the splash stays before it fades, and how long the fade takes. */
const SHOW_MS = 2000;
const STILL_MS = 900;
const FADE_MS = 450;

/**
 * Decides before the first paint whether this visit shows the splash, so the
 * page never flashes underneath first. Runs as the page is read, ahead of
 * React. The splash starts hidden, so with no JavaScript it never shows.
 * Browser tests skip it unless they ask for it (window.__splash).
 */
const DECIDE = `(function(){var d=document.getElementById('splash');if(!d)return;try{
if(sessionStorage.getItem('${SPLASH_SEEN}'))return;
if(navigator.webdriver&&!window.__splash)return;
if(/^\\/(welcome|c|pass)(\\/|$)/.test(location.pathname))return;
d.hidden=false;}catch(e){}})();`;

/**
 * The opening splash on attendee phones: the event mark, name, tagline,
 * dates and venue, once per browser session. It sits over the page, which
 * keeps loading underneath, so it never adds a wait. A tap or any key
 * skips it. Never on the welcome or check in pages.
 */
export function Splash({
  name,
  tagline,
  when,
  markSrc,
}: {
  name: string;
  tagline: string;
  when: string;
  markSrc: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);

  /** Fades out and marks the session, so it does not come back. */
  const finish = useCallback(() => {
    // Already taken off the page (sent on to the welcome step): not seen yet.
    if (!ref.current || ref.current.hidden) return;
    try {
      sessionStorage.setItem(SPLASH_SEEN, '1');
    } catch {
      // Private browsing can refuse storage: it may show once more, no harm.
    }
    setLeaving(true);
    window.setTimeout(() => setGone(true), FADE_MS);
  }, []);

  // Start the clock only if the early script showed it.
  useEffect(() => {
    if (!ref.current || ref.current.hidden) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(finish, still ? STILL_MS : SHOW_MS);
    window.addEventListener('keydown', finish, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', finish);
    };
  }, [finish]);

  // Sent on to the welcome step (or a check in link): out of the way at once,
  // with the flag left unset so it shows after they have signed in.
  if (gone || !splashAllowedOn(pathname)) return null;

  return (
    <>
      <div
        id="splash"
        ref={ref}
        hidden
        // The early script may un-hide it before React starts.
        suppressHydrationWarning
        aria-hidden="true"
        onClick={finish}
        className={`splash ${leaving ? 'splash-leaving' : ''}`}
      >
        <div className="splash-inner">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small fixed logo, shown before anything else loads */}
          <img src={markSrc} alt="" width={400} height={344} className="splash-mark" />
          <p className="splash-name">{name}</p>
          <span className="splash-line" />
          {tagline ? <p className="splash-tagline">{tagline}</p> : null}
          <p className="splash-when">{when}</p>
        </div>
        <p className="splash-skip">Tap to skip</p>
      </div>
      <script dangerouslySetInnerHTML={{ __html: DECIDE }} />
    </>
  );
}
