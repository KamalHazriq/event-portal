import Link from 'next/link';

import { slidoLink } from '@/components/ruled/RuledChrome';
import type { EventConfig } from '@/lib/event-schema';
import { readBackupMode } from '@/modules/backup/server';

/** The general Q&A, on the venue info page: tap a question to open its answer. */
export async function GeneralQA({ config }: { config: EventConfig }) {
  const { event, features } = config;
  // While the portal takes the questions, Slido is not offered.
  const onPortal = await readBackupMode().catch(() => false);
  const slido = onPortal ? null : slidoLink(config);
  const slidoCode = config.integrations.slido?.eventCode ?? '';

  const faqs: [string, React.ReactNode][] = [
    [
      'Where do I ask the speakers a question?',
      slido ? (
        <>
          On Slido:{' '}
          <a href={slido} target="_blank" rel="noopener noreferrer">
            open Slido
          </a>
          {slidoCode ? (
            <>
              {' '}
              and enter <strong className="text-ink">{slidoCode}</strong>
            </>
          ) : null}
          .
        </>
      ) : (
        <>
          Open the talk from the <Link href="/agenda">agenda</Link>. During the talk its page has an
          Ask a question button.
        </>
      ),
    ],
    [
      'How do points work?',
      features.leaderboard ? (
        <>
          Pick your name once on the <Link href="/leaderboard">leaderboard</Link>. Arriving early,
          feedback, polls and photos then earn points for you and your department.
        </>
      ) : (
        'There are no points at this event.'
      ),
    ],
    [
      'Can I share photos?',
      <>
        Yes, from the <Link href="/photos">Photos</Link> page. They appear on the big screen once
        the secretariat has approved them.
      </>,
    ],
    [
      'Is my feedback anonymous?',
      'No. Every answer carries the name you signed in with, so the team can follow up. Points only count that you sent a form, never what you wrote.',
    ],
    [
      'Can I use it on my laptop too?',
      'Yes. It works on any phone, tablet or laptop, and you can install it on each one.',
    ],
    ['Who do I ask for help?', event.helpText || 'Anyone at the registration desk.'],
  ];

  return (
    <section aria-labelledby="faq" className="scroll-mt-24">
      <h2 id="faq" className="text-lg font-bold text-ink">
        General Q&amp;A
      </h2>
      <div className="mt-2">
        {faqs.map(([q, a]) => (
          <details key={q} className="group border-t border-line py-3.5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink">
              {q}
              <span aria-hidden="true" className="text-ink-soft transition group-open:rotate-45">
                +
              </span>
            </summary>
            <div className="mt-2 text-ink-soft">{a}</div>
          </details>
        ))}
      </div>
    </section>
  );
}
