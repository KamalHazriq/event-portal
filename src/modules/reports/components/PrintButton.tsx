'use client';

import { buttonClass } from '@/components/ui/classes';
/** Opens the browser's print dialog, where "Save as PDF" makes the PDF. */
export function PrintButton({ label = 'Print or save as PDF' }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={buttonClass('primary', 'md')}>
      {label}
    </button>
  );
}
