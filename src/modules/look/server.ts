/** Reads the active style: the secretariat's choice, else the config default. */
import { getData } from '@/data';
import { tryLoadEventConfig } from '@/lib/config';
import {
  resolveStyle,
  resolveTextSize,
  SPLASH_KEY,
  STYLE_KEY,
  TEXT_SIZE_KEY,
  type PortalStyle,
  type TextSize,
} from '@/lib/look';

export async function readStyle(): Promise<PortalStyle> {
  const result = tryLoadEventConfig();
  const fallback = result.ok ? result.config.branding.style : 'classic';
  try {
    return resolveStyle(await getData().settings.get(STYLE_KEY), fallback);
  } catch {
    // No database (the static schedule preview) or a passing hiccup: the
    // config's default still gives a finished page.
    return fallback;
  }
}

/** Whether the opening splash is on. On by default, and on if the database cannot answer. */
export async function readSplashOn(): Promise<boolean> {
  try {
    return (await getData().settings.get(SPLASH_KEY)) !== 'off';
  } catch {
    return true;
  }
}

/** The text size on attendee pages. Standard if the database cannot answer. */
export async function readTextSize(): Promise<TextSize> {
  try {
    return resolveTextSize(await getData().settings.get(TEXT_SIZE_KEY));
  } catch {
    return 'standard';
  }
}
