import { EventSplash } from '@/components/EventSplash';
import { getEventConfig } from '@/lib/config';
import { PASS_PARAM } from '@/lib/event-pass';
import { logoFor, resolveTheme } from '@/lib/theme';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';

export const dynamic = 'force-dynamic';

/**
 * The event pass gate. The proxy shows this, at the address the person asked
 * for, to anyone without the pass. See src/lib/event-pass.ts.
 *
 * The form submits to the same address with ?pass=..., so the proxy checks
 * the code and, if it is right, carries on: to the Welcome page for the
 * staff number first on a new phone, then to the page they wanted.
 *
 * A first visit opens with the splash, then this card under it.
 */
export default async function PassPage({
  searchParams,
}: {
  searchParams: Promise<{ wrong?: string }>;
}) {
  const { wrong } = await searchParams;
  const config = getEventConfig();
  const logo = logoFor(config.branding, resolveTheme(config.branding, 'portal'));

  return (
    <main id="main" className="flex min-h-dvh items-center justify-center px-4 py-10">
      <EventSplash gate />
      <div className={cardClass('rise w-full max-w-md rounded-2xl p-6 shadow-xl sm:p-8')}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo} alt={config.event.shortName} className="h-12 w-auto" />

        <h1 className="mt-6 text-2xl font-bold tracking-tight text-ink">
          For {config.event.shortName} participants
        </h1>
        <p className="mt-2 text-ink-soft">
          Scan the event QR code on the screen, a poster or your table to come in. Or type the event
          code below.
        </p>

        <form method="get" data-loader="Checking the code" className="mt-6 space-y-3">
          <label htmlFor="event-code" className="block text-sm font-semibold text-ink">
            Event code
          </label>
          <input
            id="event-code"
            name={PASS_PARAM}
            required
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={wrong ? true : undefined}
            aria-describedby={wrong ? 'event-code-error' : undefined}
            className={fieldClass('block min-h-12 w-full px-4 font-mono text-lg tracking-widest')}
          />
          {wrong ? (
            <p id="event-code-error" role="alert" className="text-sm font-semibold text-warning">
              That code is not right. Check it with the secretariat.
            </p>
          ) : null}
          <button type="submit" className={buttonClass('primary', 'lg', 'w-full')}>
            Come in
          </button>
        </form>
      </div>
    </main>
  );
}
