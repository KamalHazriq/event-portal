import Link from 'next/link';

import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';
import { MAX_QUESTION, questionNotice } from '@/modules/qa/logic';

import { PanelButtons } from './PanelButtons';

/**
 * "Ask a question" on the session page, apart from the comments. The box
 * opens right here; the answer comes back to this page. "See all
 * questions" leads to the talk's questions, to vote for the best ones.
 */
export function AskQuestion({
  sessionId,
  signedInAs,
  state,
}: {
  sessionId: string;
  signedInAs: string | null;
  /** The state code after asking from this page, or null. */
  state: string | null;
}) {
  const message = questionNotice(state);
  const form = signedInAs ? (
    <form action="/api/qa/ask" method="post" className="space-y-2">
      <input type="hidden" name="sessionId" value={sessionId} />
      <input type="hidden" name="from" value="session" />
      <label htmlFor="question-text" className="block text-sm font-semibold text-ink">
        Your question
      </label>
      <textarea
        id="question-text"
        name="text"
        required
        maxLength={MAX_QUESTION}
        rows={3}
        className={fieldClass('block w-full p-3')}
      />
      <button type="submit" className={buttonClass('primary', 'lg')}>
        Send question
      </button>
    </form>
  ) : (
    <p className="text-sm text-ink">
      Questions carry your name.{' '}
      <Link
        href={`/welcome?next=${encodeURIComponent(`/session/${sessionId}#ask`)}`}
        className="font-semibold text-primary"
      >
        Choose your name
      </Link>{' '}
      to ask one.
    </p>
  );

  return (
    <section id="ask" aria-labelledby="ask-heading" className={cardClass('scroll-mt-20')}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="ask-heading" className="text-base font-bold text-ink">
          Questions for the speaker
        </h2>
        <Link href={`/qa/${sessionId}`} className="text-sm font-semibold text-primary">
          See all questions
        </Link>
      </div>
      {message ? (
        <p
          role={message.ok ? 'status' : 'alert'}
          className={`mt-3 rounded-lg border p-3 text-sm font-semibold text-ink ${
            message.ok ? 'border-success bg-success/10' : 'border-warning bg-warning/10'
          }`}
        >
          {message.text}
        </p>
      ) : null}
      <PanelButtons
        panels={[
          {
            id: 'question-write',
            label: 'Ask a question',
            content: form,
            defaultOpen: Boolean(message && !message.ok),
          },
        ]}
      />
    </section>
  );
}
