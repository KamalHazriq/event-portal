import { setBackupMode } from './actions';
import { buttonClass } from '@/components/ui/classes';

/**
 * The one switch that moves attendees from Slido to the portal's own Q&A and
 * polls. Shown on the Q&A, polls and live control pages, so it is never more
 * than one tap away if Slido fails mid session.
 */
export function BackupSwitch({
  on,
  primary = 'slido',
}: {
  on: boolean;
  /** Where questions and polls go by default (integrations.slido.primary). */
  primary?: 'slido' | 'portal';
}) {
  if (primary === 'portal') return <SlidoFallbackSwitch onPortal={on} />;
  return (
    <section
      className={[
        'rounded-xl border-2 p-4',
        on ? 'border-success bg-surface' : 'border-dashed border-line bg-muted',
      ].join(' ')}
    >
      <p className="eyebrow">Backup mode</p>
      <p className="mt-1 text-lg font-bold text-ink">
        {on ? 'On: attendees are using the portal' : 'Off: attendees are using Slido'}
      </p>
      <p className="mt-1 text-sm text-ink-soft">
        {on
          ? 'Session pages show "Ask a question" and the home page offers the open poll, in place of the Slido button.'
          : 'Turn this on only if Slido is unavailable. You can prepare polls and try everything here while it is off; attendees see none of it.'}
      </p>
      <form action={setBackupMode} className="mt-3">
        <input type="hidden" name="mode" value={on ? 'off' : 'on'} />
        <button
          type="submit"
          className={on ? buttonClass('secondary', 'md') : buttonClass('primary')}
        >
          {on ? 'Switch back to Slido' : 'Slido is down, switch to the portal'}
        </button>
      </form>
    </section>
  );
}

/**
 * The same switch when the portal is the main channel: Slido is the backup,
 * for when the portal's own Q&A or polls have trouble.
 */
function SlidoFallbackSwitch({ onPortal }: { onPortal: boolean }) {
  return (
    <section
      className={[
        'rounded-xl border-2 p-4',
        onPortal ? 'border-success bg-surface' : 'border-warning bg-surface',
      ].join(' ')}
    >
      <p className="eyebrow">Questions and polls</p>
      <p className="mt-1 text-lg font-bold text-ink">
        {onPortal ? 'In the portal (normal)' : 'On Slido (backup)'}
      </p>
      <p className="mt-1 text-sm text-ink-soft">
        {onPortal
          ? 'Session pages show "Ask a question" and the home page offers the open poll. Switch to Slido only if the portal has trouble.'
          : 'Session pages show the Slido button. Switch back once the portal works again.'}
      </p>
      <form action={setBackupMode} className="mt-3">
        <input type="hidden" name="mode" value={onPortal ? 'off' : 'on'} />
        <button
          type="submit"
          className={onPortal ? buttonClass('secondary', 'md') : buttonClass('primary')}
        >
          {onPortal ? 'The portal has trouble, switch to Slido' : 'Switch back to the portal'}
        </button>
      </form>
    </section>
  );
}
