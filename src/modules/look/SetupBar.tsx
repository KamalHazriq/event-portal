'use client';

import { useSyncExternalStore } from 'react';

/**
 * Shows the "Install the app and turn on alerts" bar only on a phone that
 * still needs it: not opened from the home screen icon yet, or alerts not
 * allowed yet. Nothing on the server's copy, so a phone that is all set
 * never sees it flash.
 */
function needsSetup(): boolean {
  const installed =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const alertsOn = 'Notification' in window && Notification.permission === 'granted';
  return !(installed && alertsOn);
}

const subscribe = (onChange: () => void) => {
  const media = window.matchMedia('(display-mode: standalone)');
  media.addEventListener('change', onChange);
  // Alerts allowed on the card below: check again when the page gets focus back.
  window.addEventListener('focus', onChange);
  return () => {
    media.removeEventListener('change', onChange);
    window.removeEventListener('focus', onChange);
  };
};

export function SetupBar({ children }: { children: React.ReactNode }) {
  const show = useSyncExternalStore(subscribe, needsSetup, () => false);
  return show ? <>{children}</> : null;
}
