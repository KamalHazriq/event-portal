import { stepCue } from '../actions';
import { SCREEN_VIEW_INFO, type ScreenView } from '@/modules/big-screen/logic';
import { cueNeighbours } from '../cues';
import { setScreenView } from '@/modules/big-screen/actions';
import type { ScreenSuggestion } from '@/modules/big-screen/suggest';
import { buttonClass } from '@/components/ui/classes';

/**
 * The cue bar at the top of the stage console: what is on the projector,
 * then Previous and Next as two matching buttons (also the arrow keys and a
 * presentation clicker). The agenda only suggests: when it suggests
 * something other than what is showing, that gets its own button.
 */
export function CuePanel({
  current,
  available,
  suggestion,
  lastChange,
}: {
  current: ScreenView;
  available: ScreenView[];
  suggestion: ScreenSuggestion | null;
  lastChange: string | null;
}) {
  const { prev, next } = cueNeighbours(current, available);
  const suggestedElsewhere = suggestion && suggestion.view !== current ? suggestion : null;
  const onSuggested = suggestion && suggestion.view === current;

  return (
    <section aria-label="Cues" className="space-y-3 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <p className="min-w-0">
          <span className="block text-sm text-ink-soft">On the projector</span>
          <span className="block font-display text-2xl font-semibold leading-tight text-ink">
            {SCREEN_VIEW_INFO[current].title}
          </span>
        </p>
        <p className="text-sm text-ink-soft">
          {onSuggested ? <span className="text-success">✓ Matches the agenda</span> : null}
          {onSuggested && lastChange ? ' · ' : null}
          {lastChange ? `Last change: ${lastChange}` : null}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <form action={stepCue}>
          <input type="hidden" name="dir" value="prev" />
          <button
            id="cue-prev"
            type="submit"
            disabled={!prev}
            className="cue-button flex min-h-16 w-full items-center gap-3 rounded-xl border-2 border-line px-3 text-left text-ink disabled:cursor-not-allowed"
          >
            <span aria-hidden="true" className="cue-arrow hidden sm:inline-grid">
              ‹
            </span>
            <span className="min-w-0">
              <span className="block text-sm text-ink-soft">Previous</span>
              <span className="block text-lg font-bold leading-tight break-words sm:truncate">
                {prev ? SCREEN_VIEW_INFO[prev].title : 'None'}
              </span>
            </span>
          </button>
        </form>
        <form action={stepCue}>
          <input type="hidden" name="dir" value="next" />
          <button
            id="cue-next"
            type="submit"
            disabled={!next}
            className={buttonClass(
              'primary',
              'lg',
              'cue-button flex min-h-16 w-full justify-between gap-3 rounded-xl border-2 border-primary px-3 text-left',
            )}
          >
            <span className="min-w-0">
              <span className="block text-sm font-normal">Next</span>
              <span className="block text-lg leading-tight break-words sm:truncate">
                {next ? SCREEN_VIEW_INFO[next].title : 'None'}
              </span>
            </span>
            <span
              aria-hidden="true"
              className="cue-arrow cue-arrow-on-primary hidden sm:inline-grid"
            >
              ›
            </span>
          </button>
        </form>
      </div>

      {suggestedElsewhere ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-accent bg-accent/10 p-3">
          <p className="min-w-0 flex-1 basis-56 text-sm text-ink">
            <span className="font-bold">
              The agenda suggests {SCREEN_VIEW_INFO[suggestedElsewhere.view].title}.
            </span>{' '}
            {suggestedElsewhere.reason}
          </p>
          <form action={setScreenView}>
            <input type="hidden" name="view" value={suggestedElsewhere.view} />
            <button type="submit" className={buttonClass('secondary', 'md', 'border-accent')}>
              Put it up
            </button>
          </form>
        </div>
      ) : null}

      <p className="hidden text-xs text-ink-soft lg:block">
        Keys: → or Page Down next, ← or Page Up previous, 1 to 9 pick a tile.
      </p>
    </section>
  );
}
