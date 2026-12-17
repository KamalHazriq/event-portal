import { eventNumbersSoon } from '@/modules/big-screen/load';
import type { NumbersTone } from '@/modules/big-screen/numbers';

// A coloured edge per family (talks, voice, photos); the words stay in the
// usual text colour, so they read well in light and dark.
const TONE: Record<NumbersTone, string> = {
  talks: 'border-l-primary',
  voice: 'border-l-accent',
  photos: 'border-l-[#E2A93B]',
};

/**
 * After the event, on Home: what everyone did together, the same counts as
 * the projector's "in numbers" screen, so people can see what their peers
 * got up to.
 */
export async function HomeNumbers({ eventName }: { eventName: string }) {
  const numbers = await eventNumbersSoon().catch(() => null);
  if (!numbers || numbers.total === 0) return null;
  const f = (n: number) => n.toLocaleString('en-GB');
  return (
    <section aria-labelledby="home-numbers-h" data-reveal className="mt-8 lg:mt-12">
      <h2 id="home-numbers-h" className="font-display text-2xl font-medium text-ink">
        {eventName} in numbers
      </h2>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="col-span-2 rounded-2xl border border-[#E2A93B]/55 bg-surface p-4 sm:col-span-3">
          <dt className="text-sm font-semibold text-ink-soft">Interactions, all together</dt>
          <dd className="mt-1 font-display text-5xl font-extrabold leading-none tabular-nums text-ink">
            {f(numbers.total)}
          </dd>
          <dd className="mt-2 text-sm text-ink-soft">
            From {f(numbers.people)} people taking part, who earned {f(numbers.points.total)} points
            between them.
          </dd>
        </div>
        {numbers.tiles
          .filter((t) => t.value > 0)
          .map((t) => (
            <div
              key={t.key}
              className={`rounded-2xl border border-l-4 border-line bg-surface p-4 ${TONE[t.tone]}`}
            >
              <dt className="text-sm font-semibold text-ink-soft">{t.label}</dt>
              <dd className="mt-1 font-display text-3xl font-extrabold leading-none tabular-nums text-ink">
                {f(t.value)}
              </dd>
            </div>
          ))}
      </dl>
    </section>
  );
}
