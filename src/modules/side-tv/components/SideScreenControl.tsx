import { FormPending } from '@/components/FormPending';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';
import { ScaledPreview } from '@/modules/big-screen/components/ScaledPreview';
import { SCREEN_VIEW_INFO } from '@/modules/big-screen/logic';

import { holdSideView, rotateSideViews } from '../actions';
import { MAX_SECONDS, MIN_SECONDS, SIDE_TV_VIEWS } from '../logic';
import type { SideTvSettings } from '../server';

/**
 * Stage control's Side screen tab, laid out like the projector's: what the
 * side screen shows now with a live preview, a tile per view (a tap holds
 * it), and the rotation (tick views, seconds each, Start rotating). The
 * projector is never affected. Settings such as which talk's comments show
 * are shared with the projector.
 */
export function SideScreenControl({ settings }: { settings: SideTvSettings }) {
  const inLoop = new Map(settings.loop.map((s) => [s.view, s.seconds]));
  const rotating = settings.mode === 'rotate';
  const total = settings.loop.reduce((sum, s) => sum + s.seconds, 0);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
        <section aria-label="Side screen preview">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">
            {rotating
              ? `On the side screen now: rotating ${settings.loop.length} ${settings.loop.length === 1 ? 'view' : 'views'}`
              : `On the side screen now: ${SCREEN_VIEW_INFO[settings.hold].title}`}
          </h2>
          {/* A new address on each change, so the preview reloads at once. */}
          <ScaledPreview
            src={`/screen/side?s=${rotating ? `rotate-${total}` : `hold-${settings.hold}`}`}
          />
          <p className="mt-2 text-sm text-ink-soft">
            On the TV: sign in, open <code>/screen/side</code>, press F11. The projector is not
            affected.
          </p>
        </section>

        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Hold one view">
          {SIDE_TV_VIEWS.map((view) => {
            const info = SCREEN_VIEW_INFO[view];
            const held = !rotating && settings.hold === view;
            const turn = rotating && inLoop.has(view);
            return (
              <li key={view}>
                <form action={holdSideView} className="h-full">
                  <input type="hidden" name="view" value={view} />
                  <button
                    type="submit"
                    aria-pressed={held}
                    title={`Hold ${info.title} on the side screen.`}
                    className={[
                      'block h-full min-h-14 w-full rounded-xl bg-surface px-3 py-2 text-left',
                      held
                        ? 'border-2 border-success'
                        : turn
                          ? 'border-2 border-accent'
                          : 'border border-line hover:border-primary',
                    ].join(' ')}
                  >
                    <span className="block font-bold leading-tight text-ink">{info.title}</span>
                    <span className="block text-xs font-semibold">
                      {held ? (
                        <span className="text-success">Holding</span>
                      ) : turn ? (
                        <span className="text-accent">In the rotation, {inLoop.get(view)} s</span>
                      ) : (
                        <span className="text-ink-soft">Tap to hold</span>
                      )}
                    </span>
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      </div>

      <section
        aria-labelledby="rotate-h"
        className={cardClass(rotating ? 'border-2 border-accent' : '')}
      >
        <h2 id="rotate-h" className="text-sm font-bold uppercase tracking-wide text-ink-soft">
          Rotate {rotating ? '(on)' : ''}
        </h2>
        <p className="mt-1 text-ink">
          {rotating
            ? `Turning through ${settings.loop.length} views, a full turn every ${total} seconds.`
            : 'Tick the views to turn through and how long each stays up, then start.'}
        </p>
        <form action={rotateSideViews} className="mt-3 space-y-3">
          <FormPending label="Saving" />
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
          <button type="submit" className={buttonClass('primary', 'md')}>
            {rotating ? 'Save the rotation' : 'Start rotating'}
          </button>
        </form>
      </section>
    </div>
  );
}
