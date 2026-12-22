/**
 * Who may use face search: the secretariat only, since 22 Dec 2026. That is
 * a device signed in with the PIN, or a phone whose chosen name is on the
 * secretariat list. Everyone else sees no sign of it.
 */
import { getAdminSession } from '@/lib/admin-guard';
import { currentPlayer } from '@/modules/points/server';

import { faceSearchAllowed } from './server';

export async function canSearchFaces(): Promise<boolean> {
  if (!faceSearchAllowed()) return false;
  if (await getAdminSession()) return true;
  return (await currentPlayer())?.isSecretariat ?? false;
}
