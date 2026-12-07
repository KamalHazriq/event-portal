'use client';

import { COMMENT_STARTERS } from '../logic';

/**
 * Three quick starts above the comment box. A tap puts the opening words in
 * the box (in place of any other quick start already there) and leaves the
 * cursor at the end, so the person only finishes the sentence. Without
 * JavaScript the box still works as a plain text box.
 */
export function CommentStarters({ target }: { target: string }) {
  function start(text: string) {
    const box = document.getElementById(target) as HTMLTextAreaElement | null;
    if (!box) return;
    const current = box.value;
    const existing = COMMENT_STARTERS.find((s) => current.startsWith(s.text));
    const rest = existing ? current.slice(existing.text.length) : current;
    box.value = text + rest.replace(/^\s+/, '');
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  }

  return (
    <div role="group" aria-label="Quick starts" className="flex flex-wrap gap-2">
      {COMMENT_STARTERS.map((s) => (
        <button
          key={s.kind}
          type="button"
          onClick={() => start(s.text)}
          className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink hover:border-primary"
        >
          <span aria-hidden="true">{s.emoji}</span>
          {s.label}
        </button>
      ))}
    </div>
  );
}
