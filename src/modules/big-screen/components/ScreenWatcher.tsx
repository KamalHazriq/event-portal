'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

/**
 * Asks every second whether Stage control changed anything, and redraws the
 * big screen straight away when it did. The regular refresh still runs for
 * live numbers; this only makes a switch on stage quick.
 */
export function ScreenWatcher({ version }: { version: string }) {
  const router = useRouter();
  const known = useRef(version);
  // The page was redrawn with a newer fingerprint: start from that one.
  useEffect(() => {
    known.current = version;
  }, [version]);

  useEffect(() => {
    let busy = false;
    const timer = window.setInterval(async () => {
      if (busy || document.visibilityState !== 'visible') return;
      busy = true;
      try {
        const response = await fetch('/api/screen/state', { cache: 'no-store' });
        const body = (await response.json()) as { ok?: boolean; v?: string | null };
        if (body.ok && body.v && body.v !== known.current) {
          known.current = body.v;
          router.refresh();
        }
      } catch {
        // No connection this second: the screen stays as it is.
      } finally {
        busy = false;
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [router]);

  return null;
}
