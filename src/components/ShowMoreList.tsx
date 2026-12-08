'use client';

import { Children, useState, type ReactNode } from 'react';

import { buttonClass } from '@/components/ui/classes';

/**
 * A long list shown a page at a time: the first few, then a button for the
 * next lot, so a talk with hundreds of comments still opens quickly.
 */
export function ShowMoreList({
  children,
  step = 20,
  className,
  noun = 'more',
}: {
  children: ReactNode;
  step?: number;
  className?: string;
  noun?: string;
}) {
  const items = Children.toArray(children);
  const [count, setCount] = useState(step);
  const left = items.length - count;
  return (
    <>
      <ul className={className}>{items.slice(0, count)}</ul>
      {left > 0 ? (
        <button
          type="button"
          onClick={() => setCount((c) => c + step)}
          className={buttonClass('secondary', 'sm', 'mt-3')}
        >
          Show {Math.min(step, left)} {noun} ({left} left)
        </button>
      ) : null}
    </>
  );
}
