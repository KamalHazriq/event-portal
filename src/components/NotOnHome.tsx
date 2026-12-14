'use client';

import { usePathname } from 'next/navigation';

/** Shows its content on every attendee page except Home, which places it itself. */
export function NotOnHome({ children }: { children: React.ReactNode }) {
  return usePathname() === '/' ? null : children;
}
