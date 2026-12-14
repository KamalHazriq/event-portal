'use client';

import { useState } from 'react';

import type { Suggestion } from '../suggestions';

/**
 * Tap a suggestion to fill in the message and "Tapping it opens". Nothing is
 * sent: the admin reads it, changes it if needed, then posts.
 */
export function SuggestedMessages({
  suggestions,
  textId,
  linkId,
  pushId,
}: {
  suggestions: Suggestion[];
  textId: string;
  linkId: string;
  pushId: string;
}) {
  const [filled, setFilled] = useState('');

  function fill(s: Suggestion) {
    const text = document.getElementById(textId) as HTMLTextAreaElement | null;
    const link = document.getElementById(linkId) as HTMLSelectElement | null;
    const push = document.getElementById(pushId) as HTMLInputElement | null;
    if (link) {
      // A link not in the list yet (one talk's feedback form) is added to it.
      if (![...link.options].some((o) => o.value === s.href)) {
        link.add(new Option(s.hrefLabel ?? s.href, s.href));
      }
      link.value = s.href;
    }
    if (push) push.checked = s.push;
    if (text) {
      text.value = s.text;
      text.dispatchEvent(new Event('input', { bubbles: true }));
      text.focus();
    }
    setFilled(s.note ? `${s.when}. ${s.note}` : s.when);
  }

  return (
    <details className="rounded-lg border border-line">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 font-semibold text-ink hover:bg-muted">
        <span>
          Suggested messages{' '}
          <span className="font-normal text-ink-soft">
            ({suggestions.length}, tap one to fill in the form)
          </span>
        </span>
      </summary>
      <ul className="divide-y divide-line border-t border-line">
        {suggestions.map((s) => (
          <li key={s.when}>
            <button
              type="button"
              onClick={() => fill(s)}
              className="pressable block min-h-11 w-full px-3 py-2 text-left hover:bg-muted"
            >
              <span className="block text-sm text-ink-soft">{s.when}</span>
              <span className="block text-ink">{s.text}</span>
              {s.note ? <span className="mt-0.5 block text-sm text-ink-soft">{s.note}</span> : null}
            </button>
          </li>
        ))}
      </ul>
      <p role="status" className="px-3 pb-2 text-sm text-ink-soft empty:hidden">
        {filled ? `Filled in “${filled}” Check it, then post.` : ''}
      </p>
    </details>
  );
}
