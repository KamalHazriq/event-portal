import Link from 'next/link';

import { cardClass } from '@/components/ui/classes';

import type { Tip } from '../tips';

/** "For you today": what this person can still do for points. Nothing when there is nothing. */
export function PointsTips({ tips, className = '' }: { tips: Tip[]; className?: string }) {
  if (tips.length === 0) return null;
  return (
    <section aria-labelledby="tips-h" className={cardClass(className)}>
      <h2 id="tips-h" className="text-base font-bold text-ink">
        For you today
      </h2>
      <ul className="mt-2 divide-y divide-line">
        {tips.map((tip) => (
          <li
            key={tip.key}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5"
          >
            <span className="min-w-0 text-ink">{tip.text}</span>
            {tip.link ? (
              <Link
                href={tip.link.href}
                className="inline-flex min-h-11 items-center font-semibold text-primary"
              >
                {tip.link.label}
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
