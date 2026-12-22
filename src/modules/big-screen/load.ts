/**
 * Gathers what one projector view needs. Server only: it reads the database.
 *
 * Shared by /screen (which follows the admin's choice) and /screen/<view>
 * (which always shows one view), so both always agree.
 */
import { getData } from '@/data';
import { heldPastEnd } from '@/lib/schedule-delay-state';
import { portalPollsAvailable } from '@/modules/backup/server';
import { getEventConfig } from '@/lib/config';
import { shortDepartment } from '@/lib/departments';
import { eventPass, passLink } from '@/lib/event-pass-server';
import { mainContributor, shortName, type Score } from '@/modules/points/logic';
import {
  LAYOUT_COUNT,
  topPhotos,
  resolveTopCount,
  resolveTopScope,
  resolveLeadersTitle,
  PHOTO_KEYS,
  photoDayOf,
  photoDayOptions,
  resolvePhotoDay,
  resolvePhotoLayout,
} from '@/modules/photos/logic';
import {
  COMMENT_KEYS,
  pickScreenComments,
  screenComments,
  reactionEmoji,
  SCREEN_REACTION_WINDOW_MS,
  resolveCommentLayout,
} from '@/modules/talk/logic';
import { loadScoreboard } from '@/modules/points/server';
import { logoFor, resolveTheme } from '@/lib/theme';
import type { EventConfig } from '@/lib/event-schema';
import { formatClock, formatShortDate, wallClockInZone, type EventNow } from '@/lib/time';
import { photoLikes } from '@/modules/photos/social';
import { posterNames } from '@/modules/photos/posters';
import { leaderDevices, readFrozenLikes } from '@/modules/photos/top-server';
import {
  minutesLeftInSession,
  resolveSurprise,
  SURPRISE_KEYS,
  surpriseInstant,
} from '@/modules/admin/logic';
import { arrivalRate, resolveCheckInDay } from '@/modules/check-in/logic';
import { bestCheckInDay } from '@/modules/check-in/best-day';
import { tallyPoll } from '@/modules/polls/logic';
import { QA_KEYS, screenQuestions } from '@/modules/qa/logic';
import { groupDraws, LUCKY_KEYS, resolveExclusions } from '@/modules/lucky-draw/logic';
import { parsePickerState, PICKER_KEY } from '@/modules/name-picker/logic';
import {
  buildAgenda,
  findNowAndNext,
  sessionStatus,
  type ResolvedSession,
} from '@/modules/schedule/logic';

import {
  arrivalCards,
  clampPodiumStep,
  guestCount,
  parsePodiumSize,
  podiumGroups,
  SCREEN_KEYS,
  resolveScreenSettings,
  type ScreenSettings,
  type ScreenView,
} from './logic';
import type {
  ArrivalsView,
  CountdownView,
  CommentsView,
  FeedbackQrView,
  LeaderboardView,
  LuckyDrawView,
  NamePickerView,
  NowNextView,
  PhotosView,
  PollView,
  QuestionsView,
  ScreenSession,
  WelcomeView,
} from './components/ScreenViews';
import type { ComponentProps } from 'react';
import type { PodiumView } from './components/PodiumView';
import type { NumbersView } from './components/NumbersView';
import { buildEventNumbers, clampNumbersStep, type EventNumbers } from './numbers';
import { isPhotoSession } from '@/modules/photos/social';
import type { LoopView } from './components/LoopView';
import {
  buildLoopItems,
  liveFactTexts,
  LOOP_COMMAND_KEY,
  LOOP_KEY,
  parseLoop,
  parseLoopCommand,
} from '@/modules/loop/logic';

/**
 * Reaction taps from the last few seconds, for the floating reactions over
 * every view. None when reactions are off, or switched off for the screen.
 */
export async function loadScreenReactions(): Promise<{ id: string; emoji: string }[]> {
  const config = getEventConfig();
  if (!config.features.reactions) return [];
  const data = getData();
  if ((await data.settings.get(COMMENT_KEYS.screenReactions)) === 'off') return [];
  const since = new Date(Date.now() - SCREEN_REACTION_WINDOW_MS).toISOString();
  return (await data.reactions.since(since, 80)).map((r) => ({
    id: r.id,
    emoji: reactionEmoji(r.kind),
  }));
}

/**
 * The talk the projector's comments are about (the one the secretariat
 * chose, else the one on now, else the next) and its approved comments,
 * newest first. Shared by the screen and Stage control.
 */
export async function loadScreenComments(now: EventNow) {
  const data = getData();
  const agenda = buildAgenda(getEventConfig());
  const chosen = await data.settings.get(COMMENT_KEYS.screenSession);
  const live = findNowAndNext(agenda, now);
  const session = agenda.byId.get(chosen ?? '') ?? live.live[0] ?? live.next ?? agenda.sessions[0];
  const comments = session ? screenComments(await data.comments.listBySession(session.id)) : [];
  return { session, comments };
}

export async function readScreenSettings(): Promise<ScreenSettings> {
  const data = getData();
  const [view, hideNames, calm] = await Promise.all([
    data.settings.get(SCREEN_KEYS.view),
    data.settings.get(SCREEN_KEYS.hideNames),
    data.settings.get(SCREEN_KEYS.calm),
  ]);
  return resolveScreenSettings({ view, hideNames, calm });
}

function toScreenSession(s: ResolvedSession): ScreenSession {
  return {
    id: s.id,
    title: s.title,
    room: s.room ?? '',
    start: formatClock(s.start),
    end: formatClock(s.end),
    speakers: s.speakers.map((sp) => sp.name).join(', '),
  };
}

function eventDates(config: EventConfig): string {
  const { startDate, endDate, timezone } = config.event;
  return startDate === endDate
    ? formatShortDate(startDate, timezone)
    : `${formatShortDate(startDate, timezone)} to ${formatShortDate(endDate, timezone)}`;
}

export type ScreenPayload =
  | { view: 'welcome'; props: ComponentProps<typeof WelcomeView> }
  | { view: 'now-next'; props: ComponentProps<typeof NowNextView> }
  | { view: 'arrivals'; props: ComponentProps<typeof ArrivalsView> }
  | { view: 'countdown'; props: ComponentProps<typeof CountdownView> }
  | { view: 'lucky-draw'; props: ComponentProps<typeof LuckyDrawView> }
  | { view: 'name-picker'; props: ComponentProps<typeof NamePickerView> }
  | { view: 'photos'; props: ComponentProps<typeof PhotosView> }
  | { view: 'qa'; props: ComponentProps<typeof QuestionsView> }
  | { view: 'poll'; props: ComponentProps<typeof PollView> }
  | { view: 'leaderboard'; props: ComponentProps<typeof LeaderboardView> }
  | { view: 'comments'; props: ComponentProps<typeof CommentsView> }
  | { view: 'podium'; props: ComponentProps<typeof PodiumView> }
  | { view: 'numbers'; props: ComponentProps<typeof NumbersView> }
  | { view: 'feedback'; props: ComponentProps<typeof FeedbackQrView> }
  | { view: 'loop'; props: ComponentProps<typeof LoopView> }
  | { view: 'slides'; props: Record<string, never> };

export async function loadScreenView(
  view: ScreenView,
  now: EventNow,
  settings: ScreenSettings,
): Promise<ScreenPayload> {
  const config = getEventConfig();
  const data = getData();

  switch (view) {
    case 'welcome':
      return {
        view,
        props: {
          name: config.event.name,
          tagline: config.event.tagline,
          dates: eventDates(config),
          venue: config.event.venue,
          portalUrl: passLink(config.event.portalUrl),
          logoPath: logoFor(config.branding, resolveTheme(config.branding, 'bigScreen')),
          accessCode: eventPass(),
        },
      };

    case 'now-next': {
      const agenda = buildAgenda(config);
      const nn = findNowAndNext(agenda, now);
      const first = nn.live[0];
      return {
        view,
        props: {
          live: nn.live.slice(0, 3).map(toScreenSession),
          // Held on a talk that runs late (manual mode): no stuck "1 min left".
          minutesLeft: first && !heldPastEnd(now.date) ? minutesLeftInSession(first, now) : null,
          next: nn.next ? toScreenSession(nn.next) : null,
          minutesUntilNext: nn.minutesUntilNext,
          nextIsLaterDay: nn.next !== null && nn.next.date !== now.date,
          nextDayLabel: nn.next
            ? `${nn.next.dayLabel}, ${formatShortDate(nn.next.date, config.event.timezone)}`
            : '',
          afterEventEnds: nn.afterEventEnds,
        },
      };
    }

    case 'arrivals': {
      const today = resolveCheckInDay(config.days, now);
      const [people, todays] = await Promise.all([
        data.attendees.list(),
        today ? data.checkIns.listByDay(today.id) : Promise.resolve([]),
      ]);
      // Nobody scans on later days, so an empty today shows the earlier day
      // with the most check-ins (Day 1) instead of "0 arrived".
      let day = today;
      let checkIns = todays;
      if (today && todays.length === 0) {
        const earlier = config.days.filter((d) => d.date < today.date);
        const lists = await Promise.all(earlier.map((d) => data.checkIns.listByDay(d.id)));
        lists.forEach((list, i) => {
          if (list.length > checkIns.length) {
            checkIns = list;
            day = earlier[i]!;
          }
        });
      }
      const count = guestCount(
        people,
        checkIns.map((c) => c.attendeeId),
      );
      const rate = arrivalRate(count.arrived, count.expected);
      const recent = [...checkIns].sort((a, b) => (a.at < b.at ? 1 : -1));
      // features.arrivalWall off means the counter only, whatever the MC picks.
      const hideNames = settings.hideNames || !config.features.arrivalWall;
      return {
        view,
        props: {
          arrived: rate.arrived,
          expected: rate.expected,
          percent: rate.percent,
          dayLabel: day?.label ?? 'today',
          cards: arrivalCards(recent, hideNames, 20).map((c) => ({
            ...c,
            department: shortDepartment(config, c.department),
          })),
          hideNames,
        },
      };
    }

    case 'countdown': {
      const [enabled, targetAt, label] = await Promise.all([
        data.settings.get(SURPRISE_KEYS.enabled),
        data.settings.get(SURPRISE_KEYS.targetAt),
        data.settings.get(SURPRISE_KEYS.label),
      ]);
      const surprise = resolveSurprise(config, { enabled, targetAt, label });
      const instant = surprise.enabled ? surpriseInstant(surprise, config.event.timezone) : null;
      return {
        view,
        props: { label: surprise.label, targetMs: instant ? instant.getTime() : null },
      };
    }

    case 'lucky-draw': {
      // Switched off in config: fall back rather than show an empty view.
      if (!config.features.luckyDraw) return loadScreenView('welcome', now, settings);

      const day = resolveCheckInDay(config.days, now);
      const [winners, checkIns, people, stored] = await Promise.all([
        data.luckyDraw.list(),
        day ? data.checkIns.listByDay(day.id) : Promise.resolve([]),
        data.attendees.list(),
        data.settings.get(LUCKY_KEYS.excluded),
      ]);
      const latest = groupDraws(winners).at(-1);
      const excluded = resolveExclusions(stored, people);
      const wonIds = new Set(winners.map((w) => w.attendeeId));

      // Names to spin through: whoever could have been drawn, shuffled, plus
      // the winners, so the spin feels like the real hat.
      const hat = checkIns.map((c) => c.attendee).filter((a) => !excluded.has(a.id));
      const spinNames = hat
        .map((a) => ({ a, k: Math.random() }))
        .sort((x, y) => x.k - y.k)
        .slice(0, 60)
        .map(({ a }) => a.name);

      return {
        view,
        props: {
          latest: latest
            ? {
                drawId: latest.drawId,
                prize: latest.prize,
                drawnAtMs: new Date(latest.drawnAt).getTime(),
                winners: latest.winners.map((w) => ({
                  key: w.id,
                  name: w.attendee.name,
                  department: shortDepartment(config, w.attendee.department),
                })),
              }
            : null,
          spinNames,
          inHat: hat.filter((a) => !wonIds.has(a.id)).length,
        },
      };
    }

    case 'name-picker': {
      const [raw, people] = await Promise.all([
        data.settings.get(PICKER_KEY),
        data.attendees.list(),
      ]);
      const latest = parsePickerState(raw).latest;
      const spinNames = people
        .filter((p) => !p.isSecretariat)
        .map((a) => ({ a, k: Math.random() }))
        .sort((x, y) => x.k - y.k)
        .slice(0, 60)
        .map(({ a }) => a.name);
      return {
        view,
        props: {
          latest: latest
            ? {
                id: latest.id,
                title: latest.title,
                fun: latest.fun !== false,
                atMs: new Date(latest.at).getTime(),
                people: latest.people.map((p) => ({
                  key: p.id,
                  name: p.name,
                  department: p.department,
                })),
              }
            : null,
          spinNames,
        },
      };
    }

    case 'photos': {
      if (!config.features.photoWall) return loadScreenView('welcome', now, settings);
      const [
        allApproved,
        layoutSetting,
        daySetting,
        liveLikes,
        posters,
        topSetting,
        scopeSetting,
        frozenLikes,
        leadersTitle,
      ] = await Promise.all([
        data.photos.list('approved'),
        data.settings.get(PHOTO_KEYS.layout),
        data.settings.get(PHOTO_KEYS.day),
        photoLikes(null).catch(() => ({
          counts: new Map<string, number>(),
          mine: new Set<string>(),
        })),
        posterNames().catch(() => new Map<string, string>()),
        data.settings.get(PHOTO_KEYS.topCount),
        data.settings.get(PHOTO_KEYS.topScope),
        readFrozenLikes().catch(() => null),
        data.settings.get(PHOTO_KEYS.leadersTitle),
      ]);
      const layout = resolvePhotoLayout(layoutSetting);
      // The Top layout ranks by the likes kept at the points freeze, when frozen.
      const likeCounts = layout === 'top' && frozenLikes ? frozenLikes : liveLikes.counts;
      // "Leaders only": photos sent from a phone a chosen leader signed in on.
      const leadersOnly = layout === 'top' && resolveTopScope(scopeSetting) === 'leaders';
      const fromLeaders = leadersOnly ? await leaderDevices().catch(() => new Set<string>()) : null;
      // One day's photos, by the day each was taken in the event's time zone.
      // Day 0 is everything sent before the first event day.
      const day = resolvePhotoDay(daySetting, config.days);
      const approved = allApproved.filter(
        (p) =>
          (!fromLeaders || fromLeaders.has(p.deviceId)) &&
          (day === 'all' ||
            photoDayOf(
              wallClockInZone(config.event.timezone, new Date(p.createdAt)).date,
              config.days,
            ) === day),
      );
      return {
        view,
        props: {
          layout,
          dayLabel:
            day === 'all'
              ? 'Overall'
              : (photoDayOptions(config.days).find((d) => d.id === day)?.label ?? undefined),
          byLabel: leadersOnly ? resolveLeadersTitle(leadersTitle) : undefined,
          slides: (layout === 'top'
            ? topPhotos(
                approved.map((p) => ({ p, likes: likeCounts.get(p.id) ?? 0 })),
                resolveTopCount(topSetting),
              ).map((t) => t.p)
            : approved.slice(0, LAYOUT_COUNT[layout])
          ).map((p) => ({
            id: p.id,
            caption: p.caption,
            width: p.width,
            height: p.height,
            likes: likeCounts.get(p.id) ?? 0,
            by: posters.get(p.deviceId),
          })),
          shareUrl: passLink(`${config.event.portalUrl.replace(/\/$/, '')}/photos`),
        },
      };
    }

    case 'qa': {
      if (!config.features.qa) return loadScreenView('welcome', now, settings);
      const agenda = buildAgenda(config);
      const qaSessions = agenda.sessions.filter((s) => s.qaEnabled);
      // The session the moderator chose, else the one running now.
      const chosen = await data.settings.get(QA_KEYS.screenSession);
      const liveNow = findNowAndNext(agenda, now).live;
      const session =
        qaSessions.find((s) => s.id === chosen) ??
        qaSessions.find((s) => liveNow.some((l) => l.id === s.id)) ??
        qaSessions[0];
      const base = config.event.portalUrl.replace(/\/$/, '');
      const list = session ? screenQuestions(await data.questions.listBySession(session.id)) : [];
      return {
        view,
        props: {
          sessionTitle: session?.title ?? '',
          askUrl: passLink(session ? `${base}/qa/${session.id}` : base),
          questions: list.map((q) => ({
            id: q.id,
            text: q.text,
            name: q.name,
            votes: q.votes,
            pinned: q.pinned,
          })),
        },
      };
    }

    case 'poll': {
      if (!config.features.polls) return loadScreenView('welcome', now, settings);
      const polls = await data.polls.list();
      const poll =
        polls.find((p) => p.status === 'open') ??
        [...polls].reverse().find((p) => p.status === 'closed' && p.revealed) ??
        null;
      const votes = poll ? await data.polls.votes(poll.id) : [];
      // Slido in use and no portal poll to show: point the room at Slido.
      const slidoOn = !poll && !(await portalPollsAvailable().catch(() => false));
      const slidoCfg = config.integrations.slido;
      const slido =
        slidoOn && slidoCfg?.enabled && (slidoCfg.eventUrl || slidoCfg.eventCode)
          ? { url: slidoCfg.eventUrl ?? null, code: slidoCfg.eventCode ?? null }
          : null;
      return {
        view,
        props: {
          slido,
          poll: poll
            ? {
                question: poll.question,
                kind: poll.kind,
                open: poll.status === 'open',
                revealed: poll.revealed,
                results: tallyPoll(poll, votes),
              }
            : null,
          voteUrl: passLink(`${config.event.portalUrl.replace(/\/$/, '')}/poll`),
        },
      };
    }

    case 'comments': {
      if (!config.features.comments) return loadScreenView('welcome', now, settings);
      const { session, comments: all } = await loadScreenComments(now);
      const [pageRaw, spotlightRaw] = await Promise.all([
        data.settings.get(COMMENT_KEYS.screenPage),
        data.settings.get(COMMENT_KEYS.screenSpotlight),
      ]);
      const layout = resolveCommentLayout(await data.settings.get(COMMENT_KEYS.screenLayout));
      const pick = pickScreenComments(all, pageRaw, spotlightRaw, layout === 'list');
      const list = pick.shown;
      return {
        view,
        props: {
          sessionTitle: session?.title ?? '',
          layout,
          spotlight: pick.spotlight,
          comments: list.map((c) => ({
            id: c.id,
            text: c.text,
            name: settings.hideNames ? '' : c.name,
            likes: c.likes,
          })),
          commentUrl: passLink(
            `${config.event.portalUrl.replace(/\/$/, '')}/session/${session?.id ?? ''}`,
          ),
        },
      };
    }

    case 'leaderboard': {
      if (!config.features.leaderboard) return loadScreenView('welcome', now, settings);
      const board = await loadScoreboard({ shared: true });
      const name = (full: string) => (settings.hideNames ? shortName(full) : full);
      return {
        view,
        props: {
          people: board.people
            // Eight show at once on a 1080p projector; the rest are a scroll away
            // (mouse wheel or arrow keys on the projector laptop).
            .slice(0, 100)
            .map((row) => ({
              id: row.attendeeId,
              rank: row.rank,
              name: name(row.name),
              department: shortDepartment(config, row.department),
              points: row.points,
            })),
          joinUrl: passLink(`${config.event.portalUrl.replace(/\/$/, '')}/me`),
        },
      };
    }

    case 'loop': {
      const [loopRaw, commandRaw] = await Promise.all([
        data.settings.get(LOOP_KEY),
        data.settings.get(LOOP_COMMAND_KEY),
      ]);
      const content = parseLoop(loopRaw);
      const command = parseLoopCommand(commandRaw);
      let facts = content.facts;
      if (content.liveFacts) {
        // Today, or Day 1 when nobody is scanned today (so never "0 checked in").
        const day = await bestCheckInDay(config.days, resolveCheckInDay(config.days, now));
        const [people, headcount, photos, comments] = await Promise.all([
          data.attendees.count().catch(() => 0),
          day ? data.checkIns.headcount(day.id).catch(() => null) : Promise.resolve(null),
          config.features.photoWall ? data.photos.list('approved').catch(() => []) : [],
          config.features.comments ? data.comments.listApproved().catch(() => []) : [],
        ]);
        facts = [
          ...facts,
          ...liveFactTexts({
            people,
            days: config.days.length,
            sessions: config.days.reduce(
              (n, d) => n + d.sessions.filter((x) => !x.hidden).length,
              0,
            ),
            venue: config.event.venue,
            checkedIn: headcount?.arrived ?? 0,
            photos: photos.length,
            comments: comments.length,
          }),
        ];
      }
      return {
        view,
        props: {
          items: buildLoopItems({ ...content, facts }),
          calm: settings.calm,
          command,
        },
      };
    }

    case 'slides':
      return { view, props: {} };

    case 'feedback': {
      if (!config.features.feedback) return loadScreenView('welcome', now, settings);
      const agenda = buildAgenda(config);
      const target = (await data.settings.get(SCREEN_KEYS.feedbackTarget)) ?? 'auto';
      const forms = agenda.sessions.filter((s) => s.feedbackEnabled && !s.hidden);
      let session: (typeof forms)[number] | null = null;
      if (target !== 'event') {
        const chosen = forms.find((s) => s.id === target);
        const nn = findNowAndNext(agenda, now);
        // The one on now with a form, else the last one that finished before now.
        const finished = forms
          .filter((s) => sessionStatus(s, now) === 'past')
          .sort((a, b) =>
            a.date === b.date ? b.endMinutes - a.endMinutes : a.date < b.date ? 1 : -1,
          )[0];
        session = chosen ?? nn.live.find((s) => s.feedbackEnabled) ?? finished ?? null;
      }
      const base = config.event.portalUrl.replace(/\/$/, '');
      return {
        view,
        props: {
          whole: session === null,
          title: session ? session.title : config.event.name,
          context: session
            ? `${session.dayLabel}, ${formatClock(session.start)} to ${formatClock(session.end)}`
            : 'Your feedback on the whole summit',
          url: passLink(`${base}/feedback/${session ? session.id : 'event'}`),
        },
      };
    }

    case 'podium': {
      if (!config.features.leaderboard) return loadScreenView('welcome', now, settings);
      const data = getData();
      const [board, sizeRaw, stepRaw] = await Promise.all([
        loadScoreboard({ shared: true }),
        data.settings.get(SCREEN_KEYS.podiumSize),
        data.settings.get(SCREEN_KEYS.podiumStep),
      ]);
      const size = parsePodiumSize(sizeRaw);
      const groups = podiumGroups(board.people, size);
      return {
        view,
        props: {
          size,
          eventName: config.event.name,
          calm: settings.calm,
          revealed: clampPodiumStep(Number(stepRaw ?? 0), groups.length),
          places: groups.map((g) => ({
            rank: g.rank,
            points: g.points,
            people: g.people.map((p) => ({
              id: p.attendeeId,
              name: settings.hideNames ? shortName(p.name) : p.name,
              department: shortDepartment(config, p.department),
              contributor: contributorText(board.scores.get(p.attendeeId)?.counts),
            })),
          })),
        },
      };
    }

    case 'numbers': {
      const data = getData();
      // Once the points are frozen, the numbers are the ones saved then: nothing
      // moves while they are presented.
      const [frozen, stepRaw] = await Promise.all([
        data.settings.get(NUMBERS_FROZEN_KEY).then(parseFrozenNumbers),
        data.settings.get(SCREEN_KEYS.numbersStep),
      ]);
      const numbers = frozen ?? (await eventNumbersSoon());
      return {
        view,
        props: {
          // "D&I Power Summit 2027 in numbers": the division's short name, then the event's.
          title: [
            config.departments?.find((d) => d.division)?.short,
            config.event.name,
            'in numbers',
          ]
            .filter(Boolean)
            .join(' '),
          step: clampNumbersStep(stepRaw ?? 0),
          calm: settings.calm,
          numbers,
        },
      };
    }

    default: {
      const unreachable: never = view;
      throw new Error(`Unknown screen view ${String(unreachable)}`);
    }
  }
}

/** A short line on where most of someone's points came from: "Photos: 42 (+210)". */
function contributorText(counts: Score['counts'] | undefined): string | undefined {
  const main = counts ? mainContributor(counts) : null;
  return main ? `${main.label}: ${main.count} (+${main.points})` : undefined;
}

/** Settings key: the event numbers saved when the points were frozen. */
export const NUMBERS_FROZEN_KEY = 'bigscreen.numbers.frozen';

/** The numbers saved at the freeze, or null (also when the saved copy is unreadable). */
export function parseFrozenNumbers(raw: string | null): EventNumbers | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as EventNumbers;
    return value && Array.isArray(value.tiles) && Array.isArray(value.pulse) && value.points
      ? value
      : null;
  } catch {
    return null;
  }
}

/**
 * Counting every photo, like, comment and vote takes a few seconds on the live
 * database, which made the switch to the numbers screen slow. So a recent count
 * is kept in memory: the screen shows it at once, and a count older than
 * NUMBERS_FRESH_MS is redone in the background for the next refresh.
 */
const NUMBERS_FRESH_MS = 20_000;
let numbersCache: { at: number; value: EventNumbers } | null = null;
let numbersCounting: Promise<EventNumbers> | null = null;

function countNumbersInBackground(): Promise<EventNumbers> {
  numbersCounting ??= computeEventNumbers()
    .then((value) => {
      numbersCache = { at: Date.now(), value };
      return value;
    })
    .finally(() => {
      numbersCounting = null;
    });
  return numbersCounting;
}

/** The numbers for the screen: a recent count at once, or a new one the first time. */
export async function eventNumbersSoon(): Promise<EventNumbers> {
  if (!numbersCache) return countNumbersInBackground();
  if (Date.now() - numbersCache.at > NUMBERS_FRESH_MS) warmEventNumbers();
  return numbersCache.value;
}

/** Starts a count when the kept one is missing or old, so the numbers screen opens at once. */
export function warmEventNumbers(): void {
  if (numbersCache && Date.now() - numbersCache.at <= NUMBERS_FRESH_MS) return;
  countNumbersInBackground().catch((error: unknown) => {
    console.error('Counting the event numbers failed', error);
  });
}

/** "The summit in numbers", counted now. */
export async function computeEventNumbers(): Promise<EventNumbers> {
  const config = getEventConfig();
  const data = getData();
  const [photos, photoLikeRows, comments, commentLikes, feedback, polls, board] = await Promise.all(
    [
      config.features.photoWall ? data.photos.list('approved') : Promise.resolve([]),
      config.features.photoWall ? data.photos.allLikes() : Promise.resolve([]),
      config.features.comments ? data.comments.listApproved() : Promise.resolve([]),
      config.features.comments ? data.comments.allLikes() : Promise.resolve([]),
      config.features.feedback ? data.feedback.listAll() : Promise.resolve([]),
      config.features.polls ? data.polls.list() : Promise.resolve([]),
      loadScoreboard({ shared: true }),
    ],
  );
  const votes = (await Promise.all(polls.map((p) => data.polls.votes(p.id)))).flat();
  const onWall = new Set(photos.map((p) => p.id));
  const scores = [...board.scores.values()];
  return buildEventNumbers({
    timezone: config.event.timezone,
    days: config.days.map((d) => ({ id: d.id, label: d.label, date: d.date })),
    photos: photos.map((p) => ({
      id: p.id,
      caption: p.caption,
      createdAt: p.createdAt,
    })),
    photoLikes: photoLikeRows.filter((l) => onWall.has(l.photoId)),
    comments: comments.map((c) => ({
      createdAt: c.createdAt,
      onPhoto: isPhotoSession(c.sessionId),
    })),
    commentLikes: commentLikes.filter((l) => !isPhotoSession(l.sessionId)),
    feedback: feedback.map((f) => ({ at: f.at })),
    pollVotes: votes.map((v) => ({ at: v.at })),
    totalPoints: scores.reduce((sum, s) => sum + s.total, 0),
    people: scores.filter((s) => s.total > 0).length,
  });
}
