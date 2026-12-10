'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { ADMIN_COOKIE, readSessionValue } from '@/lib/admin-session';

import { GUEST_COOKIE, safeNext } from './logic';

/**
 * For the secretariat only: browse the attendee pages without a name, until
 * the browser is closed. Everyone else always types their staff number.
 */
export async function skipNameForVisit(formData: FormData): Promise<void> {
  const jar = await cookies();
  const next = safeNext(formData.get('next'));
  if (!readSessionValue(jar.get(ADMIN_COOKIE)?.value))
    redirect(`/welcome?next=${encodeURIComponent(next)}`);
  // No max age: it ends with the browser session.
  jar.set(GUEST_COOKIE, '1', { httpOnly: true, sameSite: 'lax', path: '/' });
  redirect(next);
}
