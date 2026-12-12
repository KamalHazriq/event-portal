import { getData } from '@/data';

import {
  addError,
  ERROR_LOG_KEY,
  isControlFlow,
  logLine,
  parseErrorLog,
  shouldStore,
  toErrorRecord,
} from './logic';

const lastWrites = new Map<string, number>();

/**
 * Called by Next.js for every server error (src/instrumentation.ts). Logs
 * it for Google Cloud, then keeps it for the Overview page. Never throws:
 * reporting an error must not cause another.
 */
export async function reportServerError(
  err: unknown,
  request: { path: string; method: string },
  context: { routePath?: string; routeType?: string },
): Promise<void> {
  if (isControlFlow(err)) return;
  const now = new Date();
  const record = toErrorRecord(err, request, context, now);
  console.error(logLine(record));
  if (!shouldStore(lastWrites, record, now.getTime())) return;
  try {
    const settings = getData().settings;
    const list = parseErrorLog(await settings.get(ERROR_LOG_KEY));
    await settings.set(ERROR_LOG_KEY, JSON.stringify(addError(list, record)));
  } catch {
    // The database may be what failed. The log line above is enough.
  }
}

export async function readErrorLog() {
  return parseErrorLog(await getData().settings.get(ERROR_LOG_KEY));
}

export async function clearErrorLog(): Promise<void> {
  await getData().settings.remove(ERROR_LOG_KEY);
}
