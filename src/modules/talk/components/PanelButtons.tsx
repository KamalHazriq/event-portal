'use client';

import { useEffect, useRef, useState } from 'react';

import { buttonClass } from '@/components/ui/classes';

export type Panel = {
  id: string;
  label: string;
  content: React.ReactNode;
  defaultOpen?: boolean;
};

/**
 * A row of buttons, each opening its own panel under the row ("Write a
 * comment", "See all comments"). Closed until asked for, so the page stays
 * short. Opening a panel with a text box puts the cursor in it.
 */
export function PanelButtons({ panels }: { panels: Panel[] }) {
  const [open, setOpen] = useState<Set<string>>(
    () => new Set(panels.filter((p) => p.defaultOpen).map((p) => p.id)),
  );
  const tapped = useRef<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = tapped.current;
    if (!id || !open.has(id)) return;
    box.current?.querySelector<HTMLTextAreaElement>(`#${id} textarea`)?.focus();
    tapped.current = null;
  }, [open]);

  const toggle = (id: string) => {
    tapped.current = id;
    setOpen((now) => {
      const next = new Set(now);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div ref={box} className="mt-3 space-y-3">
      <div className="flex flex-wrap gap-2">
        {panels.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-expanded={open.has(p.id)}
            aria-controls={p.id}
            onClick={() => toggle(p.id)}
            className={buttonClass(open.has(p.id) ? 'secondary' : 'primary', 'md')}
          >
            {p.label}
          </button>
        ))}
      </div>
      {panels.map((p) => (
        <div key={p.id} id={p.id} hidden={!open.has(p.id)}>
          {p.content}
        </div>
      ))}
    </div>
  );
}
