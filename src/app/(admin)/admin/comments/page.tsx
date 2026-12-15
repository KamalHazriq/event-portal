import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AutoRefresh } from '@/components/AutoRefresh';
import { getData } from '@/data';
import type { CommentStatus } from '@/data/types';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { resolveEventNow } from '@/lib/time';
import { localClock } from '@/modules/reports/logic';
import { buildAgenda, findNowAndNext } from '@/modules/schedule/logic';
import {
  approveAllComments,
  moderateComment,
  setScreenReactions,
  showCommentsOnScreen,
} from '@/modules/talk/actions';
import {
  COMMENT_KEYS,
  COMMENT_STATUS_LABEL,
  commentsNeedApproval,
  isInteractiveSession,
  REACTIONS,
} from '@/modules/talk/logic';
import { setCommentApproval } from '@/modules/talk/actions';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { ShowMoreList } from '@/components/ShowMoreList';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Comments' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : null);

const TABS: (CommentStatus | 'all')[] = ['pending', 'approved', 'hidden', 'all'];

/** Comments on a photo are stored under `photo:<photo id>` instead of a session id. */
const PHOTO_PREFIX = 'photo:';
type Kind = 'session' | 'photo';

export default async function CommentsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin('/admin/comments');
  const config = getEventConfig();
  if (!config.features.comments && !config.features.reactions) notFound();

  const params = await searchParams;
  const agenda = buildAgenda(config);
  // Lunch, breaks and registration have no comments: they are not on the list.
  const sessions = agenda.sessions.filter((s) => isInteractiveSession(s));

  // The asked for talk, else the one running now, else the first.
  const live = findNowAndNext(agenda, resolveEventNow({ timezone: config.event.timezone })).live;
  const session =
    sessions.find((s) => s.id === one(params.session)) ??
    sessions.find((s) => live.some((l) => l.id === s.id)) ??
    sessions[0];

  // On now and next, at the top of the list, so the right talk is one tap away.
  const nextUp = findNowAndNext(agenda, resolveEventNow({ timezone: config.event.timezone })).next;
  const suggested = sessions.filter((s) => live.some((l) => l.id === s.id) || s.id === nextUp?.id);

  const rawTab = one(params.status);
  const askedTab = (TABS as string[]).includes(rawTab ?? '')
    ? (rawTab as CommentStatus | 'all')
    : null;

  const data = getData();
  const [everything, totals, screenReactions, approvalRaw, photos, likeMap] = await Promise.all([
    // Every talk in one list: no picking a session to moderate.
    config.features.comments ? data.comments.listAll() : Promise.resolve([]),
    session && config.features.reactions ? data.reactions.totals(session.id) : null,
    data.settings.get(COMMENT_KEYS.screenReactions),
    data.settings.get(COMMENT_KEYS.approval),
    config.features.photoWall ? data.photos.list('approved').catch(() => []) : [],
    config.features.photoWall
      ? data.photos.likeCounts().catch(() => new Map<string, number>())
      : new Map<string, number>(),
  ]);
  // Session comments and photo wall comments are kept apart.
  const isPhoto = (sessionId: string) => sessionId.startsWith(PHOTO_PREFIX);
  const sessionComments = everything.filter((c) => !isPhoto(c.sessionId));
  const photoComments = everything.filter((c) => isPhoto(c.sessionId));
  const kind: Kind = one(params.kind) === 'photo' ? 'photo' : 'session';
  const all = kind === 'photo' ? photoComments : sessionComments;
  const pendingEverywhere = everything.filter((c) => c.status === 'pending').length;
  const photoLikes = photos.reduce((sum, p) => sum + (likeMap.get(p.id) ?? 0), 0);
  const stats = [
    { label: 'Session comments', value: sessionComments.length },
    ...(config.features.photoWall
      ? [
          { label: 'Photo wall comments', value: photoComments.length },
          { label: 'Photos shared', value: photos.length },
          { label: 'Likes on photos', value: photoLikes },
        ]
      : []),
  ];
  const approvalOn = commentsNeedApproval(approvalRaw);
  const reactionsOnScreen = screenReactions !== 'off';
  const counts = { pending: 0, approved: 0, hidden: 0 };
  for (const c of all) counts[c.status] += 1;
  // Opens where the work is: Waiting when anything waits, else what is showing.
  const tab = askedTab ?? (counts.pending > 0 || approvalOn ? 'pending' : 'approved');
  // By talk in agenda order, then oldest first within each talk. Photo
  // comments: grouped by photo, the photo first commented on first.
  const order = new Map(sessions.map((s, i) => [s.id, i]));
  const firstAt = new Map<string, string>();
  for (const c of all) {
    const seen = firstAt.get(c.sessionId);
    if (!seen || c.createdAt < seen) firstAt.set(c.sessionId, c.createdAt);
  }
  const groupRank = (id: string) => order.get(id) ?? Number.MAX_SAFE_INTEGER;
  const shown = all
    .filter((c) => tab === 'all' || c.status === tab)
    .sort(
      (a, b) =>
        groupRank(a.sessionId) - groupRank(b.sessionId) ||
        (firstAt.get(a.sessionId) ?? '').localeCompare(firstAt.get(b.sessionId) ?? '') ||
        a.sessionId.localeCompare(b.sessionId) ||
        a.createdAt.localeCompare(b.createdAt),
    );
  const link = (status: string, k: Kind = kind) =>
    `/admin/comments?session=${session?.id ?? ''}&kind=${k}&status=${status}`;
  const titleOf = new Map(sessions.map((s) => [s.id, `${s.dayLabel}, ${s.start}: ${s.title}`]));

  const act = (id: string, name: string, label: string, primary = false) => (
    <form action={moderateComment}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="act" value={name} />
      <button
        type="submit"
        className={primary ? buttonClass('primary', 'sm') : buttonClass('secondary', 'sm')}
      >
        {label}
      </button>
    </form>
  );

  return (
    <div className="space-y-5">
      <AutoRefresh intervalMs={5_000} />

      <AdminPageHeader title="Comments and reactions">
        Every talk&apos;s comments in one list. With approval on, each waits here first; with it
        off, they go straight up and you can hide any.
      </AdminPageHeader>

      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Totals so far">
        {stats.map((st) => (
          <li key={st.label} className={cardClass('p-3')}>
            <p className="text-xs font-semibold text-ink-soft">{st.label}</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-ink">{st.value}</p>
          </li>
        ))}
      </ul>

      {!session ? (
        <p className={cardClass('text-ink-soft')}>The agenda has no sessions.</p>
      ) : (
        <>
          <section className={cardClass()}>
            <form method="get" action="/admin/comments" className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1 text-sm font-semibold text-ink">
                For the big screen and the reaction count: which talk
                <select
                  name="session"
                  defaultValue={session.id}
                  className={fieldClass('mt-1 block w-full font-normal')}
                >
                  {suggested.length > 0 ? (
                    <optgroup label="Suggested: on now and next">
                      {suggested.map((s) => (
                        <option key={`s-${s.id}`} value={s.id}>
                          {live.some((l) => l.id === s.id) ? 'On now' : 'Next'}: {s.title}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                  <optgroup label="All sessions">
                    {sessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.dayLabel}: {s.title}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>
              <button type="submit" className={buttonClass('secondary', 'md')}>
                Show
              </button>
            </form>

            {totals ? (
              <p className="mt-3 flex flex-wrap gap-3 text-ink" aria-label="Reactions so far">
                {REACTIONS.map((r) => (
                  <span key={r.kind} className="rounded-full bg-muted px-3 py-1 font-semibold">
                    <span aria-hidden="true">{r.emoji}</span>{' '}
                    <span className="tabular-nums">{totals[r.kind]}</span>
                    <span className="sr-only"> {r.label}</span>
                  </span>
                ))}
              </p>
            ) : null}

            <div className="mt-3 flex flex-wrap gap-2">
              {config.features.comments ? (
                <form action={showCommentsOnScreen}>
                  <input type="hidden" name="sessionId" value={session.id} />
                  <button type="submit" className={buttonClass('primary', 'sm')}>
                    Show comments on the big screen
                  </button>
                </form>
              ) : null}
              {config.features.comments ? (
                <form action={setCommentApproval}>
                  <input type="hidden" name="mode" value={approvalOn ? 'off' : 'on'} />
                  <button type="submit" className={buttonClass('secondary', 'sm')}>
                    Comments need approval: {approvalOn ? 'on' : 'off'}
                  </button>
                </form>
              ) : null}
              {config.features.reactions ? (
                <form action={setScreenReactions}>
                  <input type="hidden" name="mode" value={reactionsOnScreen ? 'off' : 'on'} />
                  <button type="submit" className={buttonClass('secondary', 'sm')}>
                    {reactionsOnScreen
                      ? 'Reactions on the big screen: on'
                      : 'Reactions on the big screen: off'}
                  </button>
                </form>
              ) : null}
              {/* Approves every waiting comment, on talks and on photos. */}
              {pendingEverywhere > 0 ? (
                <form action={approveAllComments}>
                  <input type="hidden" name="sessionId" value="" />
                  <button type="submit" className={buttonClass('secondary', 'sm')}>
                    Approve all {pendingEverywhere} waiting
                  </button>
                </form>
              ) : null}
            </div>
          </section>

          {config.features.comments ? (
            <>
              {config.features.photoWall ? (
                <nav
                  aria-label="Which comments"
                  className="inline-flex rounded-xl border border-line p-1"
                >
                  {(
                    [
                      ['session', `Session comments (${sessionComments.length})`],
                      ['photo', `Photo wall comments (${photoComments.length})`],
                    ] as const
                  ).map(([k, label]) => (
                    <Link
                      key={k}
                      href={link('all', k).replace('&status=all', '')}
                      aria-current={k === kind ? 'page' : undefined}
                      className={`pressable rounded-lg px-3 py-2 text-sm font-semibold no-underline ${
                        k === kind ? 'bg-primary text-on-primary' : 'text-ink'
                      }`}
                    >
                      {label}
                    </Link>
                  ))}
                </nav>
              ) : null}
              <nav aria-label="Filter comments" className="flex flex-wrap gap-2">
                {TABS.map((t) => (
                  <Link
                    key={t}
                    href={link(t)}
                    aria-current={t === tab ? 'page' : undefined}
                    className={`pressable rounded-full px-4 py-2 text-sm font-semibold no-underline ${
                      t === tab ? 'bg-primary text-on-primary' : 'border border-line text-ink'
                    }`}
                  >
                    {t === 'all'
                      ? `All (${all.length})`
                      : `${COMMENT_STATUS_LABEL[t]} (${counts[t]})`}
                  </Link>
                ))}
              </nav>

              {shown.length === 0 ? (
                <p className={cardClass('text-ink-soft')}>Nothing here.</p>
              ) : (
                <ShowMoreList className="space-y-2" step={30} noun="more">
                  {shown.map((c) => (
                    <li key={c.id} className={cardClass('flex gap-3')}>
                      {isPhoto(c.sessionId) ? (
                        <a
                          href={`/api/photos/${c.sessionId.slice(PHOTO_PREFIX.length)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- a small thumbnail */}
                          <img
                            src={`/api/photos/${c.sessionId.slice(PHOTO_PREFIX.length)}?size=thumb`}
                            alt="The photo"
                            loading="lazy"
                            decoding="async"
                            className="size-16 rounded-lg object-cover"
                          />
                        </a>
                      ) : null}
                      <div className="min-w-0 grow">
                        <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                          {titleOf.get(c.sessionId) ??
                            (isPhoto(c.sessionId) ? 'Photo wall' : c.sessionId)}
                        </p>
                        <p className="mt-1 text-ink">{c.text}</p>
                        <p className="mt-1 text-sm text-ink-soft">
                          {c.name || 'No name'} · {localClock(c.createdAt, config.event.timezone)} ·{' '}
                          {c.likes} likes · {COMMENT_STATUS_LABEL[c.status]}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {c.status !== 'approved' ? act(c.id, 'approve', 'Approve', true) : null}
                          {c.status !== 'hidden' ? act(c.id, 'hide', 'Hide') : null}
                          {act(c.id, 'delete', 'Delete')}
                        </div>
                      </div>
                    </li>
                  ))}
                </ShowMoreList>
              )}
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
