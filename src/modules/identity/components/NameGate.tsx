import { Suspense } from 'react';

import { askingNames, needsName } from '../server';
import { NameGateRedirect } from './NameGateRedirect';

/** On attendee pages: asks a device who it is before anything else, unless it is switched off. */
export async function NameGate() {
  if (!(await askingNames())) return null;
  const ask = await needsName();
  return (
    <Suspense fallback={null}>
      {/* A new answer from the server (after signing in or skipping) starts it afresh. */}
      <NameGateRedirect key={String(ask)} initial={ask} />
    </Suspense>
  );
}
