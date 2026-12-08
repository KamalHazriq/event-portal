'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { Icon } from '@/components/icons';

const SEEN_KEY = 'ep_feedback_prompt';

/**
 * Once the secretariat opens the summit feedback, Home asks for it once in a
 * pop up: Give feedback, or Later. Each phone sees it once; the card on Home
 * stays for anyone who chose Later.
 */
export function FeedbackPrompt({ href }: { href: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SEEN_KEY)) return;
    } catch {
      // No storage (a private window): still ask, just once on this page.
    }
    // A moment after Home appears, so it does not jump at people.
    const timer = window.setTimeout(() => setOpen(true), 1200);
    return () => window.clearTimeout(timer);
  }, []);

  const close = () => {
    setOpen(false);
    try {
      window.localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // Fine: it simply may ask again.
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;
  // On the page body, so no moving parent can shift it.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-prompt-h"
      className="fixed inset-0 z-[60] grid place-items-end bg-black/50 p-4 sm:place-items-center"
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div className="announce-card w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <span aria-hidden="true" className="badge-gold grid size-12 place-items-center rounded-2xl">
          <Icon name="thumb" className="size-6" />
        </span>
        <h2 id="feedback-prompt-h" className="mt-4 font-display text-2xl font-medium text-ink">
          How was the summit?
        </h2>
        <p className="mt-2 text-ink-soft">A few taps and a sentence. It takes about a minute.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href={href}
            onClick={close}
            className="inline-flex min-h-11 grow items-center justify-center rounded-lg bg-primary px-5 font-bold text-on-primary no-underline"
          >
            Give feedback
          </Link>
          <button
            type="button"
            onClick={close}
            className="pressable min-h-11 rounded-lg border border-line px-5 font-semibold text-ink"
          >
            Later
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
