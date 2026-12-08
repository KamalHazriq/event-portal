'use client';

import { useRouter } from 'next/navigation';
import { useRef, type ReactNode } from 'react';

/**
 * A GET form that searches as you type or pick: the page reloads its list a
 * moment after the last key, without pressing Search. The button still works
 * without the script.
 */
export function LiveSearchForm({
  action,
  className,
  label,
  children,
}: {
  action: string;
  className?: string;
  label: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const go = (form: HTMLFormElement, wait: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const qs = new URLSearchParams();
      for (const [k, v] of new FormData(form)) if (typeof v === 'string' && v.trim()) qs.set(k, v);
      router.replace(`${action}?${qs}`, { scroll: false });
    }, wait);
  };
  return (
    <form
      method="get"
      action={action}
      role="search"
      aria-label={label}
      className={className}
      onInput={(e) => go(e.currentTarget, 350)}
      onChange={(e) => {
        if ((e.target as HTMLElement).tagName === 'SELECT') go(e.currentTarget, 0);
      }}
    >
      {children}
    </form>
  );
}
