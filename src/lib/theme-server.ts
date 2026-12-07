import { cookies } from 'next/headers';

import type { EventConfig } from './event-schema';
import { resolveTheme, type ThemeName } from './theme';

/** The cookie that keeps a phone's own choice of light or dark. */
export const THEME_COOKIE = 'ep_theme';

/** The theme for the portal pages: this phone's own choice, else the event's default. */
export async function readPortalTheme(branding: EventConfig['branding']): Promise<ThemeName> {
  const chosen = (await cookies()).get(THEME_COOKIE)?.value;
  return chosen === 'light' || chosen === 'dark' ? chosen : resolveTheme(branding, 'portal');
}
