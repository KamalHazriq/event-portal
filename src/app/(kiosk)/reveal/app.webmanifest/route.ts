import { appManifest } from '@/lib/app-manifest';

export const dynamic = 'force-dynamic';

/**
 * The VIP's reveal button as a home screen app. It opens the locked reveal,
 * and the scope covers the whole site so the PIN sign in stays in the app.
 */
export function GET() {
  return appManifest({
    path: '/reveal',
    startUrl: '/reveal?lock=1',
    scope: '/',
    title: 'Reveal the champions',
    short: 'Reveal',
    about: 'The podium reveal button',
    display: 'fullscreen',
  });
}
