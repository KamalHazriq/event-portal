'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { asksName } from '../logic';

/**
 * Sends a device that has not said who it is to the Welcome page first, and
 * covers the page meanwhile so nothing flashes behind it.
 *
 * The answer from the server comes with the page, and is asked again on
 * every page change and whenever the app comes back to the screen. An
 * installed app is often only resumed, not reloaded, so without that a phone
 * signed out by the secretariat would carry on under its old name.
 */
export function NameGateRedirect({ initial }: { initial: boolean }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  const [ask, setAsk] = useState(initial);
  const asks = ask && asksName(pathname);
  const target = `/welcome?next=${encodeURIComponent(pathname + (search.size ? `?${search}` : ''))}`;

  useEffect(() => {
    let live = true;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      fetch('/api/whoami', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((body: { ask?: boolean } | null) => {
          if (live && body && typeof body.ask === 'boolean') setAsk(body.ask);
        })
        .catch(() => {});
    };
    check();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
    };
  }, [pathname]);

  useEffect(() => {
    if (asks) router.replace(target);
  }, [asks, router, target]);

  if (!asks) return null;
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-canvas p-6 text-center">
      <p className="text-ink-soft">
        One moment…{' '}
        <Link href={target} className="font-semibold text-primary">
          Tell us who you are
        </Link>
      </p>
    </div>
  );
}
