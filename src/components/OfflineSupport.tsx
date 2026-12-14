'use client';

import { useEffect, useSyncExternalStore } from 'react';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

/**
 * Registers the service worker (so pages keep a copy for patchy Wi-Fi, and
 * alerts can arrive), and says so plainly when the phone is offline.
 */
export function OfflineSupport() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
    // Tapping an alert while the app is open: go to the alert's page (sw.js).
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string } | null;
      if (data?.type !== 'open-url' || typeof data.url !== 'string') return;
      try {
        const url = new URL(data.url, window.location.origin);
        if (url.origin === window.location.origin && url.href !== window.location.href) {
          window.location.assign(url.href);
        }
      } catch {
        // Not a usable address: stay where we are.
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);

  if (online) return null;
  return (
    <div
      role="status"
      className="sticky top-0 z-50 bg-warning px-4 py-2 text-center text-sm font-semibold text-canvas"
    >
      You are offline. Showing the last copy saved on this device.
    </div>
  );
}
