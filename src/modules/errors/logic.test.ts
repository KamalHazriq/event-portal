import { describe, expect, it } from 'vitest';

import {
  addError,
  cleanMessage,
  errorsSince,
  isControlFlow,
  logLine,
  maskPath,
  MAX_ERRORS,
  parseErrorLog,
  shouldStore,
  toErrorRecord,
  type ErrorRecord,
} from './logic';

const at = (iso: string) => new Date(iso);
const record = (iso: string, message = 'Boom', page = '/session/[id]'): ErrorRecord =>
  toErrorRecord(new Error(message), { path: '/x', method: 'GET' }, { routePath: page }, at(iso));

describe('server errors', () => {
  it('ignores not found and redirects', () => {
    expect(isControlFlow({ digest: 'NEXT_REDIRECT;replace;/;307;' })).toBe(true);
    expect(isControlFlow({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })).toBe(true);
    expect(isControlFlow(new Error('real'))).toBe(false);
  });

  it('keeps nothing personal: no query, long ids masked', () => {
    expect(maskPath('/c/AbCdEfGhIjKlMnOpQrSt?staff=D1')).toBe('/c/:id');
    expect(maskPath('/session/d1-keynote')).toBe('/session/d1-keynote');
    expect(cleanMessage('bad\n token abcdefghijklmnopqrstuvwxyz0123456789 here')).toBe(
      'bad token … here',
    );
    const r = toErrorRecord(
      new Error('x'),
      { path: '/c/AbCdEfGhIjKlMnOpQrSt?a=1', method: 'POST' },
      {},
      at('2026-12-14T01:00:00Z'),
    );
    expect(r.page).toBe('/c/:id');
    expect(r.kind).toBe('render');
  });

  it('writes one JSON line Google Cloud reads as an ERROR', () => {
    const line = JSON.parse(logLine(record('2026-12-14T01:00:00Z'))) as Record<string, string>;
    expect(line.severity).toBe('ERROR');
    expect(line.alert).toBe('portal-server-error');
    expect(line.message).toContain('/session/[id]');
  });

  it('counts repeats within a minute instead of adding rows', () => {
    let list = addError([], record('2026-12-14T01:00:00Z'));
    list = addError(list, record('2026-12-14T01:00:30Z'));
    expect(list).toHaveLength(1);
    expect(list[0]?.count).toBe(2);
    list = addError(list, record('2026-12-14T01:05:00Z'));
    expect(list).toHaveLength(2);
    list = addError(list, record('2026-12-14T01:05:10Z', 'Other'));
    expect(list[0]?.message).toBe('Other');
    expect(errorsSince(list, at('2026-12-14T01:04:00Z'))).toBe(2);
    expect(errorsSince(list, at('2026-12-14T00:00:00Z'))).toBe(4);
  });

  it('keeps the list short', () => {
    let list: ErrorRecord[] = [];
    for (let i = 0; i < MAX_ERRORS + 5; i++) {
      list = addError(list, record('2026-12-14T01:00:00Z', `E${i}`));
    }
    expect(list).toHaveLength(MAX_ERRORS);
    expect(list[0]?.message).toBe(`E${MAX_ERRORS + 4}`);
  });

  it('writes a burst of the same error once a minute', () => {
    const writes = new Map<string, number>();
    const r = record('2026-12-14T01:00:00Z');
    expect(shouldStore(writes, r, 0)).toBe(true);
    expect(shouldStore(writes, r, 30_000)).toBe(false);
    expect(shouldStore(writes, record('2026-12-14T01:00:00Z', 'Other'), 30_000)).toBe(true);
    expect(shouldStore(writes, r, 61_000)).toBe(true);
  });

  it('reads back only well-formed rows', () => {
    expect(parseErrorLog(null)).toEqual([]);
    expect(parseErrorLog('nope')).toEqual([]);
    expect(parseErrorLog(JSON.stringify([record('2026-12-14T01:00:00Z'), { x: 1 }]))).toHaveLength(
      1,
    );
  });
});
