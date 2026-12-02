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
}: {
  suggestions: Suggestion[];
  textId: string;
  linkId: string;
}) {
  const [filled, setFilled] = useState('');

  function fill(s: Suggestion) {
    const text = document.getElementById(textId) as HTMLTextAreaElement | null;
    const link = document.getElementById(linkId) as HTMLSelectElement | null;
    if (link && [...link.options].some((o) => o.value === s.href)) link.value = s.href;
    if (text) {
      text.value = s.text;
      text.focus();
    }
    setFilled(s.when);
  }

  return (
    <details className="rounded-lg border border-line">
      <summary className="flex min-h-11 cursor-pointer items-center px-3 font-semibold text-ink">
        Suggested messages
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
            </button>
          </li>
        ))}
      </ul>
      <p role="status" className="px-3 pb-2 text-sm text-ink-soft empty:hidden">
        {filled ? `Filled in “${filled}”. Check it, then post.` : ''}
      </p>
    </details>
  );
}
