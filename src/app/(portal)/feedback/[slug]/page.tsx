import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { getData } from '@/data';
import { getEventConfig } from '@/lib/config';
import { DEVICE_COOKIE, readDeviceId } from '@/lib/device';
import { cookies } from 'next/headers';

import { submitFeedback } from '@/modules/feedback/actions';
import { StarRating } from '@/modules/feedback/components/StarRating';
import {
  EVENT_FORM_ID,
  EVENT_RATINGS,
  EVENT_TEXTS,
  SETTING_KEYS,
  findFeedbackForm,
  formIdFromSlug,
  MAX_COMMENT,
  problemMessage,
  type SubmissionProblem,
  bestSessionChoices,
} from '@/modules/feedback/logic';
import { readFormSettings } from '@/modules/feedback/settings';
import { currentPlayer } from '@/modules/points/server';
import { InlineValidation } from '@/components/InlineValidation';
import { FormPending } from '@/components/FormPending';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value[0] ?? null;
  return null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const form = findFeedbackForm(getEventConfig(), formIdFromSlug(slug));
  return { title: form ? `Feedback: ${form.title}` : 'Feedback' };
}

export default async function FeedbackPage({ params, searchParams }: PageProps) {
  const config = getEventConfig();
  if (!config.features.feedback) notFound();

  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const form = findFeedbackForm(config, formIdFromSlug(slug));
  if (!form) notFound();

  const [settings, me] = await Promise.all([readFormSettings(form.id), currentPlayer()]);
  const state = first(query.state);

  // Already answered on this device? Say so instead of offering the form.
  const store = await cookies();
  const deviceId = readDeviceId(store.get(DEVICE_COOKIE)?.value);
  const alreadyAnswered =
    deviceId !== null && (await getData().feedback.hasSubmitted(form.id, deviceId));

  if (form.kind === 'event' && (state === 'thanks' || (alreadyAnswered && state !== 'invalid'))) {
    const photo = await getData().settings.get(SETTING_KEYS.thanksPhoto);
    return <EventThanks name={me?.name ?? null} photo={photo} />;
  }

  if (state === 'thanks' || (alreadyAnswered && state !== 'invalid')) {
    return (
      <Done
        heading={state === 'thanks' ? 'Thank you' : 'You have already answered this one'}
        detail={
          state === 'thanks'
            ? 'Your feedback has been recorded.'
            : 'Each form takes one answer per phone, so there is nothing more to do here.'
        }
      />
    );
  }

  if (!settings.open && form.id === EVENT_FORM_ID) {
    return (
      <Done
        heading="Not open yet"
        detail="The summit feedback opens at the closing. Your phone gets an alert when it does, if alerts are on."
      />
    );
  }

  if (!settings.open) {
    return (
      <Done
        heading="This form is closed"
        detail="The secretariat has closed it. If you still want to say something, have a word with them at the desk."
      />
    );
  }

  const problems = (first(query.problems) ?? '')
    .split(',')
    .filter((value): value is SubmissionProblem => value.length > 0);

  const otherSessions = bestSessionChoices(config);

  // Nothing is anonymous: please choose your name first, then the form.
  if (!me) {
    return (
      <div className="space-y-4 py-2">
        <h1 className="text-2xl font-bold leading-tight text-ink">{form.title}</h1>
        <p className={cardClass('text-ink')}>
          Feedback is sent with your name. Please choose your name first, then come back here.
        </p>
        <Link
          href={`/welcome?next=${encodeURIComponent(`/feedback/${slug}`)}`}
          className={buttonClass('primary', 'lg')}
        >
          Find my name
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5 py-2">
      <header>
        <h1 className="text-2xl font-bold leading-tight text-ink">{form.title}</h1>
        <p className="mt-1 text-ink-soft">{form.context}</p>
      </header>

      {state === 'duplicate' ? (
        <p role="status" className="rounded-lg border border-line bg-muted p-3 text-ink">
          That one was already recorded from this device.
        </p>
      ) : null}

      {state === 'too-many' ? (
        <p role="alert" className="rounded-lg border-2 border-warning bg-warning/10 p-3 text-ink">
          That is a lot of answers in a short time. Please wait a few minutes and try again.
        </p>
      ) : null}

      {problems.length > 0 ? (
        <div role="alert" className="rounded-lg border-2 border-warning bg-warning/10 p-3 text-ink">
          <p className="font-bold">Please check the form</p>
          <ul className="mt-1 list-disc pl-5">
            {problems.map((problem) => (
              <li key={problem}>{problemMessage(problem)}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <form action={submitFeedback} className="space-y-5">
        <FormPending label="Sending" />
        <InlineValidation />
        <input type="hidden" name="formId" value={form.id} />

        {form.kind === 'event' ? (
          <EventQuestions
            days={config.days.map((d) => ({ id: d.id, label: d.label, date: d.date }))}
            sessions={otherSessions}
          />
        ) : (
          <StarRating legend="How was this session?" />
        )}

        <p className="rounded-lg border border-line bg-muted p-3 text-sm text-ink">
          Sent as <strong>{me?.name}</strong>.
        </p>

        <button type="submit" className={buttonClass('primary', 'lg', 'w-full text-lg')}>
          Send feedback
        </button>

        <p className="text-sm text-ink-soft">
          One answer per phone. You cannot change it afterwards, so have a quick read before you
          send.
          {form.kind === 'event' ? ' Questions 1 to 6 are needed; the rest are up to you.' : ''}
        </p>
      </form>
    </div>
  );
}

/** "Mon 14 Dec" from "2026-12-14". */
function shortDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
    .format(parsed)
    .replace(',', '');
}

/** A tap card that is really a radio button, so it works with no JavaScript. */
const CARD =
  'pressable relative flex min-h-12 cursor-pointer rounded-lg border border-line bg-surface px-3 py-2.5 text-ink has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-on-primary has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent';
const CARD_INPUT = 'absolute inset-0 m-0 cursor-pointer appearance-none opacity-0';

function Step({ step, title, children }: { step: number; title: string; children: ReactNode }) {
  return (
    <section className={cardClass('space-y-5')} aria-labelledby={`step-${step}`}>
      <h2 id={`step-${step}`} className="text-lg font-bold text-ink">
        <span className="block text-xs font-semibold uppercase tracking-wide text-ink-soft">
          Part {step} of 3
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function EventQuestions({
  days,
  sessions,
}: {
  days: { id: string; label: string; date: string }[];
  sessions: { id: string; title: string; day: string }[];
}) {
  const byDay = days
    .map((day) => ({ day, list: sessions.filter((s) => s.day === day.label) }))
    .filter((group) => group.list.length > 0);
  return (
    <>
      <Step step={1} title="Your ratings">
        <StarRating number={1} legend="Overall, how was the summit?" />
        {EVENT_RATINGS.map((q, i) => (
          <StarRating key={q.key} number={i + 2} name={q.key} legend={q.label} />
        ))}
      </Step>

      <Step step={2} title="Your favourites">
        <fieldset className="border-0 p-0">
          <legend className="mb-2 block font-semibold text-ink">
            <span className="question-number">5</span>
            Which day did you like the most?
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {days.map((d) => (
              <label key={d.id} className={`${CARD} flex-col items-center text-center`}>
                <input
                  type="radio"
                  name="bestDay"
                  value={d.label}
                  required
                  className={CARD_INPUT}
                />
                <span className="pointer-events-none font-bold">{d.label}</span>
                <span className="pointer-events-none text-xs opacity-80">{shortDate(d.date)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="border-0 p-0">
          <legend className="mb-2 block font-semibold text-ink">
            <span className="question-number">6</span>
            Which session was the most useful?
          </legend>
          <div className="space-y-4">
            {byDay.map(({ day, list }) => (
              <div key={day.id}>
                <p className="mb-1.5 text-sm font-semibold text-ink-soft">{day.label}</p>
                <div className="space-y-2">
                  {list.map((session) => (
                    <label key={session.id} className={`${CARD} items-center`}>
                      <input
                        type="radio"
                        name="bestSessionId"
                        value={session.id}
                        required
                        className={CARD_INPUT}
                      />
                      <span className="pointer-events-none font-semibold leading-snug">
                        {session.title}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </fieldset>
      </Step>

      <Step step={3} title="In your own words (optional)">
        {EVENT_TEXTS.map((q, i) => (
          <div key={q.key}>
            <label htmlFor={q.key} className="block font-semibold text-ink">
              <span className="question-number">{i + 7}</span>
              {q.label}
            </label>
            <textarea
              id={q.key}
              name={q.key}
              rows={3}
              maxLength={MAX_COMMENT}
              className={fieldClass('mt-2 w-full py-2')}
            />
          </div>
        ))}
      </Step>
    </>
  );
}

/** After the whole-summit form: a thank you from the team, with their photo when there is one. */
function EventThanks({ name, photo }: { name: string | null; photo: string | null }) {
  const firstName = name?.split(' ')[0];
  return (
    <div className="space-y-5 py-6">
      <div className={cardClass('space-y-3 border-gold/60 text-center')}>
        <p aria-hidden="true" className="text-4xl leading-none">
          🎉
        </p>
        <h1 className="text-2xl font-bold text-ink">
          Thank you{firstName ? `, ${firstName}` : ''}!
        </h1>
        <p className="text-ink">Your feedback has been recorded.</p>
        <p className="text-ink">
          A big thank you for making the {getEventConfig().event.shortName} a memorable one, and a
          special thank you for bringing this app to life with your photos, comments and likes.
        </p>
      </div>
      {photo ? (
        <figure className="overflow-hidden rounded-xl border border-line bg-surface">
          {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded file, served as is */}
          <img src={photo} alt="The Secretariat team" className="block h-auto w-full" />
          <figcaption className="px-4 py-3 text-center font-semibold text-ink">
            With thanks from the Secretariat team
          </figcaption>
        </figure>
      ) : null}
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/" className={buttonClass('primary', 'md')}>
          Back to the portal
        </Link>
        <Link href="/photos" className={buttonClass('secondary', 'md', 'bg-surface')}>
          See the photos
        </Link>
      </div>
    </div>
  );
}

function Done({ heading, detail }: { heading: string; detail: string }) {
  return (
    <div className="space-y-4 py-8">
      <h1 className="text-2xl font-bold text-ink">{heading}</h1>
      <p className="text-ink">{detail}</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/" className={buttonClass('primary', 'md')}>
          Back to the portal
        </Link>
        <Link href="/agenda" className={buttonClass('secondary', 'md', 'bg-surface')}>
          See the agenda
        </Link>
      </div>
    </div>
  );
}
