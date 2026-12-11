'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

import { HexLoader } from './HexLoader';

/** Gives up after this long, so a stalled request never traps the screen. */
const FAILSAFE_MS = 10_000;

/** How long a form sent by a server action stays locked at most. */
const ACTION_LOCK_MS = 8_000;

/** A form React sends itself (a server action), rather than the browser. */
function isActionForm(form: HTMLFormElement): boolean {
  return (
    (form.getAttribute('action') ?? '').startsWith('javascript:') ||
    form.querySelector('input[name^="$ACTION"]') !== null
  );
}

function unlock(form: HTMLFormElement) {
  delete form.dataset.sending;
  form.removeAttribute('aria-busy');
  form.querySelectorAll('[data-sending]').forEach((el) => el.removeAttribute('data-sending'));
}

/**
 * Two jobs for every form on the site:
 *
 * 1. Send once. A second tap on Send while the first is on its way is
 *    ignored, so a comment or question is never posted twice. The button
 *    dims while it waits (see [data-sending] in globals.css).
 * 2. A full screen hexagon loader for forms that leave the page: signing in,
 *    entering the event code, sending a comment. Mark a form with
 *    data-loader="Signing in" and it shows from the moment it is sent until
 *    the next page arrives. A form with a text box or a file picker that the
 *    browser sends gets "Sending" without being marked. It fades in after a
 *    beat, so a fast answer shows nothing.
 */
function Overlay() {
  // What was sent, and the address it was sent from.
  const [wait, setWait] = useState<{ label: string; at: string } | null>(null);
  const here = `${usePathname()}?${useSearchParams().toString()}`;
  // A new page (or the same page with a new address) means the wait is over.
  const label = wait && wait.at === here ? wait.label : null;

  useEffect(() => {
    // Runs before anything else on the page (capture on window), so a repeat
    // tap is stopped before React or the browser sends it.
    const onGuard = (event: SubmitEvent) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      if (form.dataset.sending) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      const submitter = event.submitter as HTMLElement | null;
      // Locked at once, so even two taps in the same instant send only one.
      form.dataset.sending = '1';
      form.setAttribute('aria-busy', 'true');
      submitter?.setAttribute('data-sending', '');
      // After every other handler has had its say.
      window.setTimeout(() => {
        const native = !event.defaultPrevented;
        const action = !native && isActionForm(form);
        // A form a script sends itself (photo upload) keeps its own busy state.
        if (!native && !action) {
          unlock(form);
          return;
        }
        // The browser loads a new page, which clears this. The timer covers a
        // download or a reply that never comes; React resets the form when
        // a server action is done.
        window.setTimeout(() => unlock(form), action ? ACTION_LOCK_MS : FAILSAFE_MS);
      }, 0);
    };
    const onReset = (event: Event) => {
      if (event.target instanceof HTMLFormElement) unlock(event.target);
    };
    const onSubmit = (event: SubmitEvent) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      const marked = form.dataset.loader ?? (event.submitter as HTMLElement | null)?.dataset.loader;
      const browserSent = (form.getAttribute('action') ?? '').startsWith('/');
      const text =
        marked ??
        (browserSent && form.querySelector('textarea, input[type="file"]') ? 'Sending' : null);
      if (!text) return;
      // Let the browser's own checks (required fields) and other handlers run first.
      window.setTimeout(() => {
        if (!event.defaultPrevented) {
          setWait({
            label: text,
            at: `${window.location.pathname}?${window.location.search.slice(1)}`,
          });
        }
      }, 0);
    };
    // Back and forward restore a page from memory: never come back to a
    // spinner or a locked form.
    const onShow = () => {
      setWait(null);
      document.querySelectorAll<HTMLFormElement>('form[data-sending]').forEach(unlock);
    };
    window.addEventListener('submit', onGuard, true);
    document.addEventListener('reset', onReset, true);
    document.addEventListener('submit', onSubmit);
    window.addEventListener('pageshow', onShow);
    return () => {
      window.removeEventListener('submit', onGuard, true);
      document.removeEventListener('reset', onReset, true);
      document.removeEventListener('submit', onSubmit);
      window.removeEventListener('pageshow', onShow);
    };
  }, []);

  useEffect(() => {
    if (!label) return;
    const timer = window.setTimeout(() => setWait(null), FAILSAFE_MS);
    return () => window.clearTimeout(timer);
  }, [label]);

  if (!label) return null;
  return (
    <div className="hex-overlay fixed inset-0 z-[100] flex items-center justify-center bg-canvas/95">
      <HexLoader label={label} />
    </div>
  );
}

export function FormLoader() {
  return (
    <Suspense fallback={null}>
      <Overlay />
    </Suspense>
  );
}
