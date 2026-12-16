/**
 * Whether this browser can reach the portal right now, checked with a tiny
 * request for the site icon (no database, nothing personal).
 *
 * Pages that update themselves on a timer ask this first. When a page's
 * background update fails, Next.js falls back to loading the whole page,
 * and with the Wi-Fi down that leaves the browser on its own "no connection"
 * page, which does not come back by itself. Skipping a round instead keeps
 * the page as it is until the connection returns.
 */
export async function serverReachable(timeoutMs = 3000): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch('/favicon.ico', {
      method: 'HEAD',
      cache: 'no-store',
      redirect: 'manual',
      signal: controller.signal,
    });
    // A redirect still means the server answered.
    return response.ok || response.type === 'opaqueredirect';
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
