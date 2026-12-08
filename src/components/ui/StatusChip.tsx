/**
 * A small coloured status pill: green for live or open, amber for waiting,
 * grey for closed. Always with words, never colour alone.
 */
export type ChipTone = 'live' | 'wait' | 'off';

const TONES: Record<ChipTone, string> = {
  live: 'bg-success/15 text-success border-success/40',
  wait: 'bg-warning/15 text-warning border-warning/40',
  off: 'bg-muted text-ink-soft border-line',
};

export function StatusChip({ tone, children }: { tone: ChipTone; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${TONES[tone]}`}
    >
      <span
        aria-hidden="true"
        className={`size-1.5 rounded-full bg-current ${tone === 'live' ? 'live-dot' : ''}`}
      />
      {children}
    </span>
  );
}
