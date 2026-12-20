'use client';

import { useState } from 'react';

import { buttonClass } from '@/components/ui/classes';

/** The AI helper prompt, shown in full, with a button that copies it. */
export function CopyPrompt({ text }: { text: string }) {
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('yes');
    } catch {
      setCopied('no');
    }
    setTimeout(() => setCopied(null), 4000);
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void copy()} className={buttonClass('primary', 'md')}>
          Copy the prompt
        </button>
        <p role="status" aria-live="polite" className="text-sm text-ink-soft">
          {copied === 'yes'
            ? 'Copied. Paste it into the AI chat, then paste your information under it.'
            : copied === 'no'
              ? 'Could not copy here. Select the text below and copy it.'
              : ''}
        </p>
      </div>
      <label htmlFor="ai-prompt" className="sr-only">
        The prompt
      </label>
      <textarea
        id="ai-prompt"
        readOnly
        value={text}
        rows={10}
        className="mt-2 w-full rounded-xl border border-line bg-canvas p-3 font-mono text-xs leading-relaxed text-ink"
        onFocus={(e) => e.currentTarget.select()}
      />
    </div>
  );
}
