/**
 * Reads everything the report needs, through the data adapter. Server only.
 */
import { POLL_VOTER_PREFIX } from '@/modules/polls/logic';
import { getData } from '@/data';
import { getEventConfig } from '@/lib/config';

import { computeEventNumbers } from '@/modules/big-screen/load';
import { isPhotoSession, PHOTO_SESSION_PREFIX, photoLikes } from '@/modules/photos/social';
import { computeLiveScoreboard, finalScoreboard, readFinal } from '@/modules/points/server';
import { wallClockInZone } from '@/lib/time';
import { zipName, zipOrder } from '@/modules/photos/logic';

import type { ExtraInput } from './extra-sheets';
import { localDateTime, type ReportInput } from './logic';

export async function loadReportInput(generatedAt = new Date()): Promise<ReportInput> {
  const config = getEventConfig();
  const data = getData();

  const [attendees, perDay, feedback, summaries, imports, luckyDraw, photos] = await Promise.all([
    data.attendees.list(),
    Promise.all(config.days.map((day) => data.checkIns.listByDay(day.id))),
    data.feedback.listAll(),
    data.feedback.summaries(),
    data.imports.list('slido'),
    data.luckyDraw.list(),
    data.photos.list(),
  ]);

  // The backup Q&A and polls: usually empty, since Slido runs them.
  const qaSessions = config.days.flatMap((d) => d.sessions).filter((s) => s.qaEnabled);
  const [questionLists, pollList] = await Promise.all([
    Promise.all(qaSessions.map((s) => data.questions.listBySession(s.id))),
    data.polls.list(),
  ]);
  // Who cast each vote: kept as settings rows when the vote came in.
  const pollVoters: Record<string, string> = {};
  for (const row of await data.settings.getAll()) {
    if (!row.key.startsWith(POLL_VOTER_PREFIX)) continue;
    try {
      pollVoters[row.key.slice(POLL_VOTER_PREFIX.length)] = (
        JSON.parse(row.value) as { name: string }
      ).name;
    } catch {
      // A damaged row is skipped.
    }
  }
  const pollsWithVotes = await Promise.all(
    pollList.map(async (poll) => ({ poll, votes: await data.polls.votes(poll.id) })),
  );

  const comments = await data.comments.listAll();
  const extra = await loadExtra(attendees, photos, comments);

  return {
    config,
    extra,
    questions: questionLists.flat(),
    polls: pollsWithVotes,
    comments,
    pollVoters,
    attendees,
    // listByDay carries the person too; the report only needs the check in.
    checkIns: perDay.flat().map(({ attendee: _attendee, ...checkIn }) => checkIn),
    feedback,
    summaries,
    imports,
    luckyDraw,
    photos: {
      approved: photos.filter((p) => p.status === 'approved').length,
      total: photos.length,
    },
    generatedAt,
  };
}

type Loaded = Awaited<ReturnType<ReturnType<typeof getData>['attendees']['list']>>;
type Photos = Awaited<ReturnType<ReturnType<typeof getData>['photos']['list']>>;
type Comments = Awaited<ReturnType<ReturnType<typeof getData>['comments']['listAll']>>;

/** Points, the final standings, every photo and the summit in numbers. */
async function loadExtra(
  attendees: Loaded,
  photos: Photos,
  comments: Comments,
): Promise<ExtraInput> {
  const config = getEventConfig();
  const tz = config.event.timezone;
  const data = getData();
  const [board, final, likes, links, numbers, photoLikeRows, commentLikeRows] = await Promise.all([
    computeLiveScoreboard(),
    readFinal(),
    config.features.photoWall ? photoLikes(null) : Promise.resolve(null),
    data.players.links(),
    computeEventNumbers(),
    config.features.photoWall ? data.photos.allLikes() : Promise.resolve([]),
    config.features.comments ? data.comments.allLikes() : Promise.resolve([]),
  ]);
  const people = new Map(attendees.map((a) => [a.id, a]));

  const points = board.people.map((row) => {
    const score = board.scores.get(row.attendeeId);
    return {
      rank: row.rank,
      name: row.name,
      department: row.department,
      secretariat: Boolean(people.get(row.attendeeId)?.isSecretariat),
      total: row.points,
      bonus: score?.bonus ?? 0,
      counts: score?.counts ?? {},
    };
  });

  const finalStandings = final.final
    ? {
        at: localDateTime(final.final.at, tz),
        rows: (await finalScoreboard(final.final)).people.map((r) => ({
          rank: r.rank,
          name: r.name,
          department: r.department,
          total: r.points,
        })),
      }
    : undefined;

  // The secretariat sees who shared every photo, whatever the wall shows.
  const sharer = new Map<string, string>();
  for (const link of links) {
    const name = people.get(link.attendeeId)?.name;
    if (name) sharer.set(link.deviceId, name);
  }
  const commentsOn = new Map<string, number>();
  for (const c of comments) {
    if (!isPhotoSession(c.sessionId) || c.status !== 'approved') continue;
    const id = c.sessionId.slice(PHOTO_SESSION_PREFIX.length);
    commentsOn.set(id, (commentsOn.get(id) ?? 0) + 1);
  }
  const first = config.days[0]?.date ?? '';
  const dayLabel = (iso: string) => {
    const date = wallClockInZone(tz, new Date(iso)).date;
    const day = config.days.find((d) => d.date === date);
    if (day) return day.label;
    return date < first ? 'Before the event' : 'After the event';
  };
  // The same numbering as the photos zip: approved photos, oldest first.
  const approvedOldest = zipOrder(photos);
  const fileOf = new Map(approvedOldest.map((p, i) => [p.id, zipName(i)]));
  const photoById = new Map(photos.map((p) => [p.id, p]));
  const photoRows = [...photos]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((p) => ({
      file: fileOf.get(p.id) ?? '',
      sharedAt: localDateTime(p.createdAt, tz),
      day: dayLabel(p.createdAt),
      by: sharer.get(p.deviceId) ?? '',
      caption: p.caption,
      status: p.status,
      likes: likes?.counts.get(p.id) ?? 0,
      comments: commentsOn.get(p.id) ?? 0,
    }));

  const photoComments = comments
    .filter((c) => isPhotoSession(c.sessionId))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((c) => {
      const id = c.sessionId.slice(PHOTO_SESSION_PREFIX.length);
      return {
        file: fileOf.get(id) ?? '',
        caption: photoById.get(id)?.caption ?? '',
        name: c.name,
        text: c.text,
        likes: c.likes,
        status: c.status,
        postedAt: localDateTime(c.createdAt, tz),
      };
    });

  // Every like, one row each, so the race and the busiest minute can be rebuilt.
  const commentById = new Map(comments.map((c) => [c.id, c]));
  const sessionTitle = new Map(config.days.flatMap((d) => d.sessions).map((s) => [s.id, s.title]));
  const likeRows = [
    ...photoLikeRows.map((l) => {
      const photo = photoById.get(l.photoId);
      return {
        sortAt: l.at,
        at: localDateTime(l.at, tz),
        day: dayLabel(l.at),
        kind: 'Photo' as const,
        what: fileOf.get(l.photoId) ?? '(photo not on the wall)',
        where: photo?.caption ?? '',
        by: sharer.get(l.deviceId) ?? '',
        owner: photo ? (sharer.get(photo.deviceId) ?? '') : '',
        commentPostedAt: '',
      };
    }),
    ...commentLikeRows.map((l) => {
      const comment = commentById.get(l.commentId);
      const where = isPhotoSession(l.sessionId)
        ? `Photo ${fileOf.get(l.sessionId.slice(PHOTO_SESSION_PREFIX.length)) ?? ''}`.trim()
        : (sessionTitle.get(l.sessionId) ?? l.sessionId);
      return {
        // The comment's own time, only to keep the rows in a sensible order.
        sortAt: l.at,
        at: '',
        day: dayLabel(l.at),
        kind: 'Comment' as const,
        what: comment?.text ?? '',
        where,
        by: sharer.get(l.deviceId) ?? '',
        owner: sharer.get(l.ownerDeviceId) ?? comment?.name ?? '',
        commentPostedAt: localDateTime(l.at, tz),
      };
    }),
  ]
    .sort((a, b) => a.sortAt.localeCompare(b.sortAt))
    .map(({ sortAt: _sortAt, ...row }) => row);

  return {
    points,
    finalStandings,
    photoRows,
    photoComments,
    likes: likeRows,
    numbers,
    dayLabels: config.days.map((d) => d.label),
  };
}
