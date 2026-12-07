import { SCREEN_VIEW_INFO } from '@/modules/big-screen/logic';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';
import { FormPending } from '@/components/FormPending';

import { saveSideTv } from '../actions';
import { MAX_SECONDS, MIN_SECONDS, SIDE_TV_VIEWS } from '../logic';
import type { SideTvSettings } from '../server';

/**
 * Stage control's Side TV card: the TV beside the stage, on /screen/side,
 * rotating through the ticked views or holding one, whatever the projector
 * shows. One form, saved with one button.
 */
export function SideTvPanel({ settings }: { settings: SideTvSettings }) {
  const inLoop = new Map(settings.loop.map((s) => [s.view, s.seconds]));
  const total = settings.loop.reduce((sum, s) => sum + s.seconds, 0);

  return (
    <section id="side-tv" aria-labelledby="side-tv-h" className={cardClass('scroll-mt-24')}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="side-tv-h" className="text-sm font-bold uppercase tracking-wide text-ink-soft">
          Side TV
        </h2>
        <a href="/screen/side" target="_blank" rel="noopener" className="text-sm font-semibold">
          Open the side TV ↗
        </a>
      </div>
      <p className="mt-1 text-ink">
        {settings.mode === 'hold' ? (
          <>
            Holding <strong>{SCREEN_VIEW_INFO[settings.hold].title}</strong>.
          </>
        ) : (
          <>
            Rotating {settings.loop.length} {settings.loop.length === 1 ? 'view' : 'views'}, a full
            turn every {total} seconds. The projector is not affected.
          </>
        )}
      </p>

      <form action={saveSideTv} className="mt-3 space-y-4">
        <FormPending label="Saving" />
        <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
          <legend className="mb-1 text-sm font-semibold text-ink">Mode</legend>
          <label className="flex min-h-11 items-center gap-2 text-ink">
            <input
              type="radio"
              name="mode"
              value="rotate"
              defaultChecked={settings.mode === 'rotate'}
              className="size-5"
            />
            Rotate through the ticked views
          </label>
          <label className="flex min-h-11 items-center gap-2 text-ink">
            <input
              type="radio"
              name="mode"
              value="hold"
              defaultChecked={settings.mode === 'hold'}
              className="size-5"
            />
            Hold one view
          </label>
        </fieldset>

        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          View to hold
          <select name="hold" defaultValue={settings.hold} className={fieldClass('max-w-xs')}>
            {SIDE_TV_VIEWS.map((view) => (
              <option key={view} value={view}>
                {SCREEN_VIEW_INFO[view].title}
              </option>
            ))}
          </select>
        </label>

        <fieldset>
          <legend className="mb-1 text-sm font-semibold text-ink">
            Views to rotate, and seconds each
          </legend>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {SIDE_TV_VIEWS.map((view) => (
              <li
                key={view}
                className="flex flex-wrap items-center justify-between gap-3 px-3 py-2"
              >
                <label className="flex min-h-11 items-center gap-3 text-ink">
                  <input
                    type="checkbox"
                    name={`on-${view}`}
                    defaultChecked={inLoop.has(view)}
                    className="size-5"
                  />
                  {SCREEN_VIEW_INFO[view].title}
                </label>
                <label className="flex items-center gap-2 text-sm text-ink-soft">
                  <span className="sr-only">Seconds for {SCREEN_VIEW_INFO[view].title}</span>
                  <input
                    type="number"
                    name={`sec-${view}`}
                    min={MIN_SECONDS}
                    max={MAX_SECONDS}
                    defaultValue={inLoop.get(view) ?? (view === 'photos' ? 60 : 15)}
                    className={fieldClass('w-24 tabular-nums')}
                  />
                  seconds
                </label>
              </li>
            ))}
          </ul>
        </fieldset>

        <button type="submit" className={buttonClass('primary', 'md')}>
          Save the side TV
        </button>
      </form>
    </section>
  );
}
