'use client';

import { useEffect, useState } from 'react';

/**
 * A live character count under a text field. Past `soft` it warns, but never
 * stops the typing: long text is allowed, it just may not fit everywhere.
 */
export function CharHint({
  targetId,
  soft,
  warning,
  note,
}: {
  targetId: string;
  soft: number;
  warning: string;
  note?: string;
}) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const field = document.getElementById(targetId) as
      HTMLTextAreaElement | HTMLInputElement | null;
    if (!field) return;
    const update = () => setCount(field.value.length);
    update();
    field.addEventListener('input', update);
    // A suggested message fills the field from code, then sends "input" or "change".
    field.addEventListener('change', update);
    field.form?.addEventListener('reset', () => setTimeout(update));
    return () => {
      field.removeEventListener('input', update);
      field.removeEventListener('change', update);
    };
  }, [targetId]);

  const over = count > soft;
  return (
    <p className={`mt-1 text-sm ${over ? 'font-semibold text-[#B54708]' : 'text-ink-soft'}`}>
      <span aria-live="polite">
        {count} of {soft} characters.
        {over ? ` ${warning}` : null}
      </span>
      {note ? ` ${note}` : null}
    </p>
  );
}
