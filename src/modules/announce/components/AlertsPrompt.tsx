'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/icons';
import { InstallApp } from '@/components/InstallApp';

import { AlertsOptIn, currentSubscription, detect } from './AlertsOptIn';

/** When "Not now" was last tapped, so the popup waits a while before asking again. */
const ASKED_KEY = 'ep-alerts-asked';
/** Asks again after this long: about once a day. */
const ASK_AGAIN_MS = 20 * 60 * 60 * 1000;
/** Let the page (and the splash) settle before asking. */
const DELAY_MS = 4_000;

function askedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(ASKED_KEY));
    return Number.isFinite(at) && Date.now() - at < ASK_AGAIN_MS;
  } catch {
    return false;
  }
}

function rememberAsked(): void {
  try {
    localStorage.setItem(ASKED_KEY, String(Date.now()));
  } catch {
    // Storage blocked (private mode): it asks again next visit, no harm.
  }
}

/** Pages where the popup would get in the way. */
function quietPage(path: string): boolean {
  return /^\/(welcome|join|feedback|poll|photos\/share)/.test(path);
}

/**
 * A popup that asks people to turn on alerts, once a day until they do. On
 * an iPhone in Safari it first shows how to add the portal to the Home
 * Screen, since alerts only work from there. Phones that cannot get alerts,
 * or have blocked them, are never asked.
 */
export function AlertsPrompt() {
  const path = usePathname();
  const box = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'ask' | 'install' | null>(null);
  const seen = useRef(false);

  useEffect(() => {
    if (seen.current || quietPage(path) || askedRecently()) return;
    // Automated test browsers skip it, like the splash, unless a test asks for it.
    const w = window as Window & { __alertsPrompt?: boolean };
    if (navigator.webdriver && !w.__alertsPrompt) return;
    const timer = setTimeout(async () => {
      // Something else is open (the splash, a photo): try again on the next page.
      if (document.querySelector('dialog[open], .splash')) return;
      const support = detect();
      let next: typeof mode = null;
      if (support === 'install-first') next = 'install';
      if (support === 'ready') {
        const sub = await currentSubscription().catch(() => null);
        if (!sub) next = 'ask';
        else {
          const status = (await fetch(`/api/push?endpoint=${encodeURIComponent(sub.endpoint)}`)
            .then((r) => r.json())
            .catch(() => ({ on: true }))) as { on?: boolean };
          if (status.on !== true) next = 'ask';
        }
      }
      if (!next) {
        seen.current = true;
        return;
      }
      seen.current = true;
      setMode(next);
    }, DELAY_MS);
    return () => clearTimeout(timer);
  }, [path]);

  useEffect(() => {
    const dialog = box.current;
    if (mode && dialog && !dialog.open) dialog.showModal();
  }, [mode]);

  function close() {
    rememberAsked();
    box.current?.close();
    setMode(null);
  }

  if (!mode) return null;
  return (
    <dialog
      ref={box}
      aria-labelledby="alerts-prompt-title"
      onClose={() => {
        rememberAsked();
        setMode(null);
      }}
      className="alerts-prompt m-auto mb-0 w-full max-w-md rounded-t-3xl bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-ink shadow-2xl backdrop:bg-black/50 sm:mb-auto sm:rounded-3xl"
    >
      <div className="flex items-start justify-between gap-3">
        {/* Focus starts on the title, so it is read first and no button looks pressed. */}
        <h2
          id="alerts-prompt-title"
          tabIndex={-1}
          autoFocus
          className="flex items-center gap-2 text-xl font-bold outline-none"
        >
          <Icon name="bell" className="size-6 text-primary" />
          Don’t miss a thing
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-ink/5"
        >
          <Icon name="close" className="size-5" />
        </button>
      </div>
      <p className="mt-2 text-ink">
        Turn on alerts for announcements, polls and feedback reminders during the summit.
      </p>
      <div className="mt-4">
        {mode === 'install' ? (
          <>
            <p className="text-sm text-ink-soft">
              On iPhone, alerts only work from the Home Screen. Add it, open the portal from the new
              icon, then turn alerts on.
            </p>
            <InstallApp className="mt-3" />
          </>
        ) : (
          <AlertsOptIn onDone={() => setTimeout(close, 1500)} />
        )}
      </div>
      <button
        type="button"
        onClick={close}
        className="mt-3 min-h-11 w-full rounded-xl font-semibold text-ink-soft hover:bg-ink/5"
      >
        Not now
      </button>
    </dialog>
  );
}
