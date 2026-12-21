'use client';

import { useEffect } from 'react';

const KEY = 'faces.autoRead';
const EVERY_MS = 5 * 60 * 1000;

/**
 * Asks the server to read a few new photos for faces, at most once every
 * five minutes from this phone. Shows nothing.
 */
export function FaceAutoRead() {
  useEffect(() => {
    try {
      const last = Number(localStorage.getItem(KEY) ?? 0);
      if (Date.now() - last < EVERY_MS) return;
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      // No storage (private window): still ask, the server limits it.
    }
    void fetch('/api/faces/read', { method: 'POST', keepalive: true }).catch(() => undefined);
  }, []);
  return null;
}
