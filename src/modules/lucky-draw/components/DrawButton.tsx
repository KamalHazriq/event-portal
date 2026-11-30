'use client';

import { useFormStatus } from 'react-dom';
import { buttonClass } from '@/components/ui/classes';

/** Says "Drawing" while the server works, so nobody presses it twice. */
export function DrawButton({
  disabled,
  label = 'Draw',
  pendingLabel = 'Drawing...',
}: {
  disabled: boolean;
  label?: string;
  pendingLabel?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={disabled || pending} className={buttonClass('primary', 'lg')}>
      {pending ? pendingLabel : label}
    </button>
  );
}
