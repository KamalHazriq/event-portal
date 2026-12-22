import Link from 'next/link';
import type { ReactNode } from 'react';

import { Icon, type IconName } from '../icons';
import { capsLabelClass, cx } from '../ui/classes';

export type Stat = {
  label: string;
  value: ReactNode;
  /** The total, when the number is part of one: "83 / 90". */
  of?: ReactNode;
  note?: ReactNode;
  /** Makes the whole box a link. */
  href?: string;
  icon?: IconName;
  /** 0 to 100: a bar under the number. */
  percent?: number;
  /** Something is waiting: the icon turns amber. */
  alert?: boolean;
};

/** One number in a box, the same on every secretariat page. */
export function StatTile({ stat }: { stat: Stat }) {
  const box = 'flex h-full min-w-0 flex-col rounded-xl border border-line bg-surface p-4 sm:p-5';
  const inside = (
    <>
      <span className="flex min-h-8 items-start justify-between gap-3">
        <span className={capsLabelClass('min-w-0 text-ink-soft')}>{stat.label}</span>
        {stat.icon ? (
          <span
            className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
              stat.alert ? 'bg-warning/15 text-warning' : 'bg-primary/15 text-primary'
            }`}
          >
            <Icon name={stat.icon} className="size-[1.1rem]" />
          </span>
        ) : null}
      </span>
      <span className="mt-3 block">
        <span className="block text-3xl font-bold leading-none tabular-nums tracking-tight text-ink sm:text-4xl">
          {stat.value}
          {stat.of !== undefined ? (
            <span className="text-xl font-semibold text-ink-soft"> / {stat.of}</span>
          ) : null}
        </span>
        {stat.percent !== undefined ? (
          <span
            aria-hidden="true"
            className="mt-3 block h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: `${stat.percent}%` }}
            />
          </span>
        ) : null}
        {stat.note ? (
          <span className="mt-2 block text-xs text-ink-soft sm:text-sm">{stat.note}</span>
        ) : null}
      </span>
    </>
  );
  return stat.href ? (
    <Link href={stat.href} className={cx(`pressable card-hover ${box} no-underline`)}>
      {inside}
    </Link>
  ) : (
    <div className={box}>{inside}</div>
  );
}

/** A row of number boxes: two across on a phone, as many as fit on a laptop. */
export function StatRow({ stats, label }: { stats: Stat[]; label: string }) {
  return (
    <section aria-label={label}>
      <ul className="stagger grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] max-sm:[&>*:first-child:nth-last-child(odd)]:col-span-2">
        {stats.map((stat) => (
          <li key={stat.label} className="min-w-0">
            <StatTile stat={stat} />
          </li>
        ))}
      </ul>
    </section>
  );
}
