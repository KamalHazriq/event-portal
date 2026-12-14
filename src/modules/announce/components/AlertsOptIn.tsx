'use client';

import { Icon } from '@/components/icons';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { alertSupport, type AlertSupport } from '../logic';
import { buttonClass, cardClass } from '@/components/ui/classes';

export function detect(): AlertSupport {
  const nav = navigator as Navigator & { standalone?: boolean };
  const ios =
    /iPad|iPhone|iPod/.test(nav.userAgent) ||
    (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  return alertSupport({
    serviceWorker: 'serviceWorker' in nav,
    pushManager: 'PushManager' in window,
    notification: 'Notification' in window,
    ios,
    standalone: window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true,
    permission: 'Notification' in window ? Notification.permission : null,
  });
}

const noop = () => () => undefined;

/** How to unblock alerts, in this device's own words. */
function blockedHelp(): string {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) {
    return 'On the iPhone: Settings, Notifications, pick the portal from the list, then turn on Allow Notifications.';
  }
  if (/Android/.test(ua) && window.matchMedia('(display-mode: standalone)').matches) {
    // Installed as an app: there is no address bar to tap.
    return 'Press and hold the app icon on your home screen, tap App info, then Notifications, and turn them on.';
  }
  if (/Android/.test(ua)) {
    return 'Tap the icon at the left of the address bar, then Permissions (or Notifications), and choose Allow.';
  }
  return 'Click the icon at the left of the address bar, set Notifications to Allow, then reload the page.';
}

/** The browser wants the key as bytes. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration('/');
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/**
 * "Get event alerts on this device." Explains first, asks the browser only
 * when tapped, and says plainly when a phone cannot (or must be added to
 * the home screen first, on iPhone).
 */
export function AlertsOptIn({
  team = false,
  onDone,
}: {
  team?: boolean;
  /** Called once alerts are on (the popup closes itself then). */
  onDone?: () => void;
}) {
  // Attendees who have not turned alerts on get a card that stands out, so
  // they do not miss the talk reminders. The team card stays plain.
  const box = team
    ? cardClass()
    : 'alerts-ask rounded-2xl border-2 border-primary bg-primary/10 p-4 shadow-lg shadow-primary/20 sm:p-5';
  const support = useSyncExternalStore(noop, detect, () => 'unknown' as AlertSupport);
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (support !== 'ready') return;
    currentSubscription()
      .then(async (sub) => {
        if (!sub) return setOn(false);
        // The server has the last word: the secretariat may have removed this
        // device from the alerts list, and then it should offer to turn them on again.
        const status = (await (
          await fetch(`/api/push?endpoint=${encodeURIComponent(sub.endpoint)}`)
        ).json()) as { on?: boolean; team?: boolean };
        setOn(team ? status.team === true : status.on === true);
      })
      .catch(() => setOn(false));
  }, [support, team]);

  async function turnOn() {
    setBusy(true);
    setProblem('');
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setProblem('Alerts were not allowed. You can change this in the browser settings.');
        return;
      }
      const { publicKey } = (await (await fetch('/api/push')).json()) as { publicKey: string };
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes(publicKey),
        }));
      const response = await fetch('/api/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...sub.toJSON(), ...(team ? { team: true } : {}) }),
      });
      if (!response.ok) throw new Error('save failed');
      setOn(true);
      onDone?.();
    } catch {
      setProblem('Alerts could not be turned on. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      const sub = await currentSubscription();
      if (sub) {
        await fetch('/api/push', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: sub.endpoint, ...(team ? { team: true } : {}) }),
        });
        // Turning team alerts off leaves the phone's ordinary alerts alone.
        if (!team) await sub.unsubscribe();
      }
      setOn(false);
    } finally {
      setBusy(false);
    }
  }

  if (support === 'unknown' || support === 'unsupported') return null;

  if (support === 'install-first') {
    return (
      <section aria-label="Event alerts" className={box}>
        <p className="flex items-center gap-2 text-lg font-bold text-ink">
          <Icon name="bell" className="size-6 text-primary" />
          Get event alerts
        </p>
        <p className="mt-1 text-sm text-ink">
          On iPhone, add the portal to your Home Screen first (Share, then Add to Home Screen), then
          open it from the new icon and turn alerts on.
        </p>
      </section>
    );
  }

  if (support === 'blocked') {
    return (
      <section aria-label="Event alerts" className={box}>
        <p className="font-bold text-ink">
          <Icon name="bell" className="mr-1 inline size-4 align-text-bottom" />
          Alerts are switched off for this site
        </p>
        <details className="mt-1">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">
            How to allow them
          </summary>
          <p className="text-sm text-ink-soft">{blockedHelp()}</p>
        </details>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className={buttonClass('secondary', 'md', 'mt-3')}
        >
          Allowed: check again
        </button>
      </section>
    );
  }

  if (on) {
    return (
      <p className="flex flex-wrap items-center gap-2 text-sm text-ink-soft" role="status">
        <Icon name="bell" className="mr-1 inline size-4 align-text-bottom" />
        {team ? 'Team alerts are on for this device.' : 'Event alerts are on for this device.'}
        <button
          type="button"
          onClick={() => void turnOff()}
          disabled={busy}
          className="min-h-11 font-semibold text-primary"
        >
          Turn off
        </button>
      </p>
    );
  }

  return (
    <section aria-label="Event alerts" className={box}>
      <p className={`flex items-center gap-2 font-bold text-ink ${team ? '' : 'text-lg'}`}>
        <Icon name="bell" className={team ? 'size-4' : 'size-6 text-primary'} />
        {team ? 'Get team alerts on this device' : 'Alerts are off on this phone'}
      </p>
      <p className={`mt-1 text-sm ${team ? 'text-ink-soft' : 'text-ink'}`}>
        {team
          ? 'For the secretariat: set-up reminders, photos and comments waiting, and messages sent to the team only. Attendees never get these.'
          : 'Turn them on for announcements, polls and feedback reminders. Turn off any time.'}
      </p>
      <button
        type="button"
        onClick={() => void turnOn()}
        disabled={busy || on === null}
        className={buttonClass(
          'primary',
          team ? 'md' : 'lg',
          team ? 'mt-3' : 'mt-3 w-full sm:w-auto',
        )}
      >
        {busy ? 'Turning on…' : team ? 'Turn on team alerts' : 'Turn on alerts'}
      </button>
      {problem ? (
        <p role="alert" className="mt-2 text-sm font-semibold text-warning">
          {problem}
        </p>
      ) : null}
    </section>
  );
}
