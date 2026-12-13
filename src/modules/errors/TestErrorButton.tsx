'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { buttonClass } from '@/components/ui/classes';

/** Sends one test error, then refreshes the Overview so it shows in the list. */
export function TestErrorButton() {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={state === 'sending'}
        className={buttonClass('secondary', 'sm')}
        onClick={async () => {
          setState('sending');
          // The server answers 500 on purpose.
          await fetch('/api/errors/test', { method: 'POST' }).catch(() => null);
          setState('sent');
          router.refresh();
        }}
      >
        Send a test error
      </button>
      <span role="status" className="text-ink-soft">
        {state === 'sent' ? 'Sent.' : ''}
      </span>
    </span>
  );
}
