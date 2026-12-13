/**
 * Runs once when the server starts, before it takes requests. Loads the
 * secretariat's saved edits to the agenda and event details, so the very
 * first page already shows them.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { refreshConfigOverlay } = await import('./lib/config-sync');
  await refreshConfigOverlay(true);
  const { refreshScheduleDelay } = await import('./lib/schedule-delay');
  await refreshScheduleDelay(true);
}

/**
 * Every server error: one ERROR line in the server log (Google Cloud
 * Logging can email an alert on it) and a short note on the Secretariat
 * Overview page. See src/modules/errors.
 */
export async function onRequestError(
  err: unknown,
  request: { path: string; method: string },
  context: { routePath?: string; routeType?: string },
): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') {
    console.error(err);
    return;
  }
  try {
    const { reportServerError } = await import('./modules/errors/server');
    await reportServerError(err, request, context);
  } catch {
    // Reporting must never fail the request a second time.
  }
}
