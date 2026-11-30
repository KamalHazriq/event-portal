'use client';

import { usePathname } from 'next/navigation';

import { AdminSearch } from './AdminSearch';

/**
 * Pages worked at speed on a phone, where the top of the screen belongs to the
 * job (scan, next cue). The tabs are still there to move around.
 */
const TASK_PAGES = ['/admin/desk', '/admin/big-screen'];

/** The page search in the phone header, left off on the task pages above. */
export function AdminPhoneSearch({ hidden }: { hidden: string[] }) {
  const pathname = usePathname();
  if (TASK_PAGES.some((page) => pathname === page || pathname.startsWith(`${page}/`))) return null;
  return (
    <div className="px-4 pb-2">
      <AdminSearch hidden={hidden} />
    </div>
  );
}
