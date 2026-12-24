/**
 * Spotting links that are still placeholders in the event config, so the
 * portal shows "coming soon" instead of sending people to a dead page, and
 * the secretariat sees what is left to fill in.
 */
const PLACEHOLDER_HOSTS = ['example.com', 'example.org', 'example.net', 'example.invalid'];

export function isPlaceholderUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  // A file uploaded to this portal, such as /files/abc123.
  if (url.startsWith('/files/')) return false;
  if (/REPLACE|TODO|TBC|TBA/i.test(url)) return true;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return PLACEHOLDER_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return true;
  }
}

/** Text that still says it is waiting for a decision. */
export function looksUnconfirmed(text: string | null | undefined): boolean {
  return /\b(to confirm|tbc|tba|to be confirmed|placeholder)\b/i.test(text ?? '');
}

/**
 * The link saved for a download that is not ready yet. The secretariat types
 * "soon" (or leaves the link empty) in Admin → Event info; the portal then
 * shows "Coming soon" rather than a link.
 */
export const COMING_SOON_URL = 'https://example.invalid/coming-soon';

/** What the admin typed as a link, with "soon", "TBA" or nothing meaning not ready yet. */
export function linkOrComingSoon(typed: string): string {
  return /^(|soon|coming soon|tba|tbc|-)$/i.test(typed.trim()) ? COMING_SOON_URL : typed.trim();
}

/** How a saved link is shown back in the editor: "soon" for one not ready yet. */
export function linkForEditor(url: string): string {
  return isPlaceholderUrl(url) ? 'soon' : url;
}

/** True when a download, or at least one of its files, can be opened. */
export function resourceHasSomethingReady(resource: {
  url: string;
  files: { url: string }[];
}): boolean {
  return !isPlaceholderUrl(resource.url) || resource.files.some((f) => !isPlaceholderUrl(f.url));
}
