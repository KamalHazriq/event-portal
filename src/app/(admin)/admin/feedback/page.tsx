import type { Metadata } from 'next';
import Link from 'next/link';

import { getData } from '@/data';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { updateFormOpen } from '@/modules/feedback/admin-actions';
import { EVENT_FORM_ID, feedbackForms, slugForFormId } from '@/modules/feedback/logic';
import { readAllFormSettings } from '@/modules/feedback/settings';
import { buttonClass, cardClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { StatRow } from '@/components/admin/StatTile';
import { eventIsOver } from '@/lib/event-over';
import { StatusChip } from '@/components/ui/StatusChip';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Feedback' };

/**
 * Results for every feedback form, and the settings that govern them.
 *
 * Each control is a small form posting to a Server Action, so the whole page
 * works without JavaScript.
 */
export default async function AdminFeedbackPage() {
  await requireAdmin('/admin/feedback');

  const config = getEventConfig();
  const every = feedbackForms(config);
  // After the event the whole-summit form is the one people look for first.
  const forms = eventIsOver()
    ? [...every].sort((a, b) => Number(b.id === EVENT_FORM_ID) - Number(a.id === EVENT_FORM_ID))
    : every;
  const [{ byForm }, summaries] = await Promise.all([
    readAllFormSettings(forms),
    getData().feedback.summaries(),
  ]);

  const summaryFor = new Map(summaries.map((summary) => [summary.formId, summary]));
  const totalResponses = summaries.reduce((count, summary) => count + summary.responses, 0);
  const rated = summaries.filter((s) => s.averageRating !== null && s.responses > 0);
  const ratedAnswers = rated.reduce((count, s) => count + s.responses, 0);
  const average =
    ratedAnswers > 0
      ? rated.reduce((sum, s) => sum + (s.averageRating ?? 0) * s.responses, 0) / ratedAnswers
      : null;
  const openForms = forms.filter((f) => byForm.get(f.id)?.open).length;

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Feedback">
        {totalResponses} {totalResponses === 1 ? 'answer' : 'answers'} across {forms.length} forms.
      </AdminPageHeader>

      {!config.features.feedback ? (
        <p className="rounded-lg border-2 border-warning bg-warning/10 p-3 font-semibold text-ink">
          Feedback is switched off in config/event.json, so nobody can answer these forms yet. Set
          features.feedback to true.
        </p>
      ) : null}

      <StatRow
        label="Feedback so far"
        stats={[
          {
            label: 'Answers',
            value: totalResponses,
            note: `Across ${forms.length} forms`,
            icon: 'message',
          },
          {
            label: 'Average rating',
            value: average === null ? '–' : average.toFixed(1),
            of: average === null ? undefined : 5,
            note: average === null ? 'No ratings yet' : 'Every form together',
            icon: 'star',
          },
          {
            label: 'Open forms',
            value: openForms,
            of: forms.length,
            note: openForms > 0 ? 'Still taking answers' : 'All closed',
            icon: 'check',
          },
        ]}
      />

      <section aria-labelledby="forms">
        <h2 id="forms" className="text-lg font-bold text-ink">
          Forms
        </h2>
        <p className="mb-2 text-sm text-ink-soft">
          Press a name to read the answers. Every answer carries the name the person signed in with.
        </p>
        <ul className={cardClass('divide-y divide-line p-0')}>
          {forms.map((form) => {
            const settings = byForm.get(form.id);
            const summary = summaryFor.get(form.id);
            const responses = summary?.responses ?? 0;
            const rating = summary?.averageRating ?? null;

            return (
              <li
                key={form.id}
                className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_5rem_5.5rem_12.5rem]"
              >
                <div className="min-w-0 max-md:col-span-2">
                  <Link
                    href={`/admin/feedback/${slugForFormId(form.id)}`}
                    className="font-bold text-ink no-underline hover:text-primary hover:underline"
                  >
                    {form.title}
                  </Link>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
                    {form.context}
                    <StatusChip tone={settings?.open ? 'live' : 'off'}>
                      {settings?.open ? 'Open' : 'Closed'}
                    </StatusChip>
                  </p>
                </div>
                <p className="whitespace-nowrap tabular-nums text-ink max-md:flex max-md:gap-3 md:contents">
                  <span className="font-bold md:text-right">
                    {rating === null ? (
                      <span className="font-normal text-ink-soft">No stars</span>
                    ) : (
                      <>
                        {rating.toFixed(1)} <span aria-hidden="true">★</span>
                        <span className="sr-only"> out of 5</span>
                      </>
                    )}
                  </span>
                  <span className="md:text-right">
                    <span className="font-bold">{responses}</span>{' '}
                    <span className="text-sm text-ink-soft">
                      {responses === 1 ? 'answer' : 'answers'}
                    </span>
                  </span>
                </p>
                <form action={updateFormOpen} className="flex justify-end">
                  <input type="hidden" name="formId" value={form.id} />
                  <input type="hidden" name="open" value={settings?.open ? 'closed' : 'open'} />
                  <button type="submit" className={buttonClass('secondary', 'sm')}>
                    {settings?.open ? 'Close this form' : 'Closed, reopen it'}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
