import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { AutoRefresh } from '@/components/AutoRefresh';
import { getData } from '@/data';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { controlPoll, createPoll, editPoll, loadPollsFromConfig } from '@/modules/backup/actions';
import { scheduledPollTimes } from '@/modules/backup/poll-schedule-server';
import { formatClock, formatShortDate } from '@/lib/time';
import { BackupSwitch } from '@/modules/backup/BackupSwitch';
import { questionsChannel, readBackupMode } from '@/modules/backup/server';
import { PollResultsView } from '@/modules/polls/components/PollResultsView';
import {
  MAX_OPTIONS,
  MAX_POLL_QUESTION,
  MIN_OPTIONS,
  POLL_KIND_LABEL,
  POLL_KINDS,
  tallyPoll,
  POLL_VOTER_PREFIX,
} from '@/modules/polls/logic';
import { FormPending } from '@/components/FormPending';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { StatusChip } from '@/components/ui/StatusChip';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Polls' };

const STATUS = {
  draft: 'Ready, not opened yet',
  open: 'Open for answers',
  closed: 'Closed',
} as const;

export default async function PollsAdminPage() {
  await requireAdmin('/admin/polls');
  const config = getEventConfig();
  if (!config.features.polls) notFound();

  const data = getData();
  const [backupOn, polls, schedule] = await Promise.all([
    readBackupMode(),
    data.polls.list(),
    scheduledPollTimes(),
  ]);
  const tz = config.event.timezone;
  /** "Tue 15 Dec, 2:30 pm" from a local "2026-12-15T14:30". */
  const when = (local: string) =>
    `${formatShortDate(local.slice(0, 10), tz)}, ${formatClock(local.slice(11, 16))}`;
  const allVotes = await Promise.all(polls.map((poll) => data.polls.votes(poll.id)));
  const results = polls.map((poll, i) => tallyPoll(poll, allVotes[i] ?? []));
  // Nothing is anonymous: who voted, and for what.
  const voters = new Map<string, string>();
  for (const row of await data.settings.getAll()) {
    if (!row.key.startsWith(POLL_VOTER_PREFIX)) continue;
    try {
      voters.set(
        row.key.slice(POLL_VOTER_PREFIX.length),
        (JSON.parse(row.value) as { name: string }).name,
      );
    } catch {
      // Skip a damaged row.
    }
  }
  const whoVoted = (pollIndex: number) => {
    const poll = polls[pollIndex]!;
    return (allVotes[pollIndex] ?? []).map((v) => ({
      name: voters.get(`${poll.id}.${v.deviceId}`) ?? 'Name not recorded',
      said:
        poll.kind === 'wordcloud'
          ? (v.choices[0] ?? '')
          : v.choices.map((c) => poll.options[Number(c)] ?? c).join(', '),
    }));
  };
  const loaded = new Set(polls.map((p) => p.id));
  const notLoaded = config.polls.filter((p) => !loaded.has(`config-${p.id}`)).length;
  const anyOpen = polls.some((p) => p.status === 'open');

  const button = (id: string, act: string, label: string, primary = false) => (
    <form action={controlPoll}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="act" value={act} />
      <button type="submit" className={buttonClass(primary ? 'primary' : 'secondary', 'sm')}>
        {label}
      </button>
    </form>
  );

  return (
    <div className="space-y-5">
      {/* Votes arrive while a poll is open. */}
      <AutoRefresh intervalMs={4_000} enabled={anyOpen} />

      <AdminPageHeader title="Polls">
        One poll is open at a time, and each phone answers once. Opening one, by hand or on a timer,
        alerts every phone.
      </AdminPageHeader>

      <p className={cardClass('text-sm text-ink')}>
        <strong>Suggested: 2 or 3 polls a day.</strong> Each sends an alert; more makes people turn
        alerts off.
      </p>

      <BackupSwitch on={backupOn} primary={questionsChannel()} />

      {notLoaded > 0 ? (
        <section className={cardClass('flex flex-wrap items-center justify-between gap-3')}>
          <p className="text-ink">
            {notLoaded} prepared {notLoaded === 1 ? 'poll' : 'polls'} in the config file{' '}
            {notLoaded === 1 ? 'is' : 'are'} not loaded yet.
          </p>
          <form action={loadPollsFromConfig}>
            <button type="submit" className={buttonClass('primary', 'md')}>
              Load prepared polls
            </button>
          </form>
        </section>
      ) : null}

      {polls.length === 0 ? (
        <p className={cardClass('text-ink-soft')}>
          No polls yet. Load the prepared ones or write one below.
        </p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {polls.map((poll, i) => {
            const r = results[i];
            return (
              <li
                key={poll.id}
                className={[
                  'flex flex-col rounded-xl bg-surface p-4',
                  poll.status === 'open' ? 'border-2 border-success' : 'border border-line',
                ].join(' ')}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">
                    {POLL_KIND_LABEL[poll.kind]}
                  </p>
                  <StatusChip
                    tone={
                      poll.status === 'open' ? 'live' : poll.status === 'draft' ? 'wait' : 'off'
                    }
                  >
                    {poll.status === 'open' ? 'Live' : poll.status === 'draft' ? 'Ready' : 'Closed'}
                  </StatusChip>
                </div>
                <h2 className="mt-1 text-lg font-bold leading-tight text-ink">{poll.question}</h2>
                <p className="mt-1 text-sm text-ink-soft">
                  {STATUS[poll.status]}. {r?.voters ?? 0} answered.{' '}
                  {poll.revealed ? 'Results are showing.' : 'Results are hidden from the room.'}
                </p>
                {schedule.get(poll.id) && poll.status === 'draft' ? (
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-primary/10 px-3 py-2 text-sm text-ink">
                    <span>
                      Opens by itself at <strong>{when(schedule.get(poll.id) ?? '')}</strong>
                    </span>
                    {button(poll.id, 'unschedule', 'Cancel the timer')}
                  </div>
                ) : null}

                <div className="mt-3 flex-1">
                  {r ? <PollResultsView kind={poll.kind} results={r} /> : null}
                </div>

                <details className="mt-3 rounded-lg border border-line p-3">
                  <summary className="cursor-pointer text-sm font-semibold text-ink">
                    Who voted what ({r?.voters ?? 0})
                  </summary>
                  {whoVoted(i).length === 0 ? (
                    <p className="mt-2 text-sm text-ink-soft">No votes yet.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-line text-sm">
                      {whoVoted(i).map((v, k) => (
                        <li key={k} className="flex flex-wrap justify-between gap-2 py-1.5">
                          <span className="font-semibold text-ink">{v.name}</span>
                          <span className="text-ink-soft">{v.said}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </details>

                <div className="mt-4 flex flex-wrap gap-2">
                  {poll.status === 'open'
                    ? button(poll.id, 'close', 'Close', true)
                    : button(poll.id, 'open', poll.status === 'closed' ? 'Reopen' : 'Open', true)}
                  {poll.revealed
                    ? button(poll.id, 'conceal', 'Hide results')
                    : button(poll.id, 'reveal', 'Reveal results')}
                  {button(poll.id, 'screen', 'Put on the big screen')}
                </div>

                {poll.status === 'draft' && (r?.voters ?? 0) === 0 ? (
                  <details className="mt-3 rounded-lg border border-line p-3">
                    <summary className="cursor-pointer text-sm font-semibold text-ink">
                      Edit, or set a time to open
                    </summary>
                    <PollFields
                      action={editPoll}
                      id={poll.id}
                      question={poll.question}
                      kind={poll.kind}
                      options={poll.options.join('\n')}
                      openAt={schedule.get(poll.id) ?? ''}
                      submit="Save changes"
                    />
                  </details>
                ) : null}

                {poll.status !== 'open' ? (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-semibold text-ink-soft">
                      Delete this poll
                    </summary>
                    <form action={controlPoll} className="mt-2 flex flex-wrap items-center gap-3">
                      <input type="hidden" name="id" value={poll.id} />
                      <input type="hidden" name="act" value="delete" />
                      <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
                        <input
                          type="checkbox"
                          name="confirm"
                          value="yes"
                          required
                          className="size-5"
                        />
                        Yes, delete it and its {r?.voters ?? 0} answers
                      </label>
                      <button type="submit" className={buttonClass('secondary', 'sm')}>
                        Delete
                      </button>
                    </form>
                  </details>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <section className={cardClass()}>
        <h2 className="text-lg font-bold text-ink">Write a new poll</h2>
        <PollFields action={createPoll} submit="Add the poll" />
      </section>
    </div>
  );
}

/** The fields of a poll, for writing a new one and for editing one not yet opened. */
function PollFields({
  action,
  submit,
  id,
  question = '',
  kind = 'single',
  options = '',
  openAt = '',
}: {
  action: (formData: FormData) => Promise<void>;
  submit: string;
  id?: string;
  question?: string;
  kind?: (typeof POLL_KINDS)[number];
  options?: string;
  openAt?: string;
}) {
  return (
    <form action={action} className="mt-3 space-y-3">
      <FormPending label="Saving the poll" />
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <label className="block text-sm font-semibold text-ink">
        Question
        <input
          name="question"
          type="text"
          required
          defaultValue={question}
          maxLength={MAX_POLL_QUESTION}
          className={fieldClass('mt-1 block w-full font-normal')}
        />
      </label>
      <label className="flex flex-col items-start text-sm font-semibold text-ink">
        Type
        <select
          name="kind"
          defaultValue={kind}
          className={fieldClass('mt-1 block w-full font-normal sm:w-auto')}
        >
          {POLL_KINDS.map((k) => (
            <option key={k} value={k}>
              {POLL_KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-semibold text-ink">
        Choices, one per line ({MIN_OPTIONS} to {MAX_OPTIONS}). Leave empty for a word cloud.
        <textarea
          name="options"
          rows={4}
          defaultValue={options}
          className={fieldClass('mt-1 block w-full py-2 font-normal')}
        />
      </label>
      <label className="block text-sm font-semibold text-ink">
        Open by itself at (optional, event time)
        <input
          name="openAt"
          type="datetime-local"
          defaultValue={openAt}
          className={fieldClass('mt-1 block w-full font-normal sm:w-auto')}
        />
        <span className="mt-1 block font-normal text-ink-soft">
          Leave empty to open it by hand. At that time it opens, closes any other open poll, and
          sends the alert.
        </span>
      </label>
      <button type="submit" className={buttonClass('primary', 'md')}>
        {submit}
      </button>
    </form>
  );
}
