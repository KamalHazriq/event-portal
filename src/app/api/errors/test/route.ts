/**
 * Throws on purpose, so the secretariat can check that a server error shows
 * on the Overview page and reaches the Google Cloud alert. Admin only.
 */
import { requireAdminApi } from '@/lib/admin-guard';

export const dynamic = 'force-dynamic';

export async function POST(): Promise<Response> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;
  throw new Error('Test error from the Secretariat. Safe to ignore.');
}
