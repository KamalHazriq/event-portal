/**
 * The one interface every storage back end implements.
 *
 * Brief hard rule 4: all reads and writes go through this. Components and
 * pages never import the database, so the store is swappable.
 *
 * One implementation, written against Prisma (src/data/prisma/store.ts),
 * serves two stores: SQLite for local work and tests, and Postgres (Neon)
 * when hosted on Firebase App Hosting. Another kind of store would be a new
 * folder in src/data implementing this same interface. No page changes.
 *
 * Scope note: this covers the modules that are confirmed and imminent, which
 * are check in (Module 4), feedback (Module 5), the admin console
 * (Module 6) and uploaded spreadsheets for the report (Module 7). Everything in the brief now has its repository here. They are left out on
 * purpose: Q&A and polls are backup only because the event runs on Slido, and
 * photo storage still needs a GRC answer, so their shape is not settled and
 * guessing it now would only create rework.
 */
import type {
  ActivityEntry,
  Attendee,
  AttendeeImportResult,
  AttendeeImportRow,
  CheckIn,
  CheckInMethod,
  CheckInWithAttendee,
  Comment,
  CommentStatus,
  DeviceLink,
  PushSubscriptionRecord,
  FeedbackEntry,
  FeedbackSummary,
  Headcount,
  ImportedSheet,
  ImportSource,
  LuckyDrawWinnerWithAttendee,
  OperatorPresence,
  Photo,
  PhotoStatus,
  Poll,
  PollKind,
  PollStatus,
  PollVote,
  Question,
  QuestionStatus,
  Reaction,
  ReactionKind,
  Setting,
} from './types';

export interface AttendeeRepository {
  /** Everyone, ordered by the "no" column then name. */
  list(): Promise<Attendee[]>;
  get(id: string): Promise<Attendee | null>;
  /** Used by the QR scanner at the registration desk. */
  findByCheckInToken(token: string): Promise<Attendee | null>;
  findByStaffNo(staffNo: string): Promise<Attendee | null>;
  /**
   * Saves an email learned from a business card, only if the person has
   * none yet, so their next scan matches at once.
   */
  rememberEmail(id: string, email: string): Promise<void>;
  /** The manual fallback at the desk: match on part of a name or staff number. */
  search(query: string, limit?: number): Promise<Attendee[]>;
  count(): Promise<number>;
  /** The department list, for the headcount breakdown. */
  departments(): Promise<string[]>;
  /**
   * Loads the attendee CSV. Matches on staff number, so re-importing a
   * corrected file updates people instead of duplicating them, and existing
   * check in tokens survive (printed name tags keep working).
   */
  importRows(rows: AttendeeImportRow[]): Promise<AttendeeImportResult>;
  /**
   * Removes everyone, to start again after a wrong upload. Their check ins,
   * phone links and lucky draw wins go with them. Returns how many.
   */
  removeAll(): Promise<number>;
  /** Corrects one person's details by hand. Their check ins and points stay. */
  update(
    id: string,
    patch: {
      name: string;
      title: string;
      department: string;
      remark: string;
      email: string;
      /** A corrected staff number. The caller checks nobody else has it. */
      staffNo?: string;
    },
  ): Promise<boolean>;
  /** Marks people as secretariat, or not. Returns how many changed. */
  setSecretariat(ids: string[], value: boolean): Promise<number>;
  /** Removes one person (the test participant), with their check ins and phone links. */
  remove(id: string): Promise<boolean>;
}

export interface CheckInRepository {
  /**
   * Records an arrival. Checking in twice on the same day is not an error,
   * it returns the existing record, because at a busy desk a double scan
   * must not look like a failure.
   */
  create(input: {
    attendeeId: string;
    dayId: string;
    method: CheckInMethod;
    byOperator: string;
    /**
     * The demo seed passes this, so arrival times look like a real morning
     * rather than all landing in the same second. A desk that saved the check
     * in while offline passes the time it happened (checked by the route).
     * Otherwise a real arrival is recorded when it happens.
     */
    at?: string;
  }): Promise<{ checkIn: CheckIn; alreadyCheckedIn: boolean }>;
  /** Undo, for a scan of the wrong tag. */
  remove(attendeeId: string, dayId: string): Promise<boolean>;
  /** Undo every check in on one day, or on all days. For testing before the event. */
  clear(dayId?: string): Promise<number>;
  get(attendeeId: string, dayId: string): Promise<CheckIn | null>;
  listByDay(dayId: string): Promise<CheckInWithAttendee[]>;
  /** For the arrival wall on the big screen. Newest first. */
  recent(dayId: string, limit?: number): Promise<CheckInWithAttendee[]>;
  /** Who has not arrived yet, for the desk to chase. */
  listMissing(dayId: string): Promise<Attendee[]>;
  headcount(dayId: string): Promise<Headcount>;
}

export interface FeedbackRepository {
  /**
   * One submission per device per form. Returns duplicate: true instead of
   * throwing, so the page can say "thank you, already received".
   */
  submit(input: {
    formId: string;
    kind: FeedbackEntry['kind'];
    rating: number | null;
    answers: Record<string, string>;
    attendeeId: string | null;
    displayName: string;
    deviceId: string;
    /** Only the demo seed passes this. See checkIns.create. */
    at?: string;
  }): Promise<{ entry: FeedbackEntry | null; duplicate: boolean }>;
  hasSubmitted(formId: string, deviceId: string): Promise<boolean>;
  listByForm(formId: string): Promise<FeedbackEntry[]>;
  listAll(): Promise<FeedbackEntry[]>;
  /** Who sent which form, without the answers: all the points need. */
  listSenders(): Promise<Pick<FeedbackEntry, 'formId' | 'deviceId' | 'attendeeId' | 'at'>[]>;
  summary(formId: string): Promise<FeedbackSummary>;
  /** Every form that has at least one response, for the admin overview. */
  summaries(): Promise<FeedbackSummary[]>;
}

export type SettingsQuery = {
  /** Only the keys that start with this. Read straight from the store, never a cached copy. */
  prefix?: string;
  /** Leave out the keys that start with any of these. */
  excludePrefixes?: readonly string[];
};

export interface SettingsRepository {
  get(key: string): Promise<string | null>;
  /**
   * Every setting, or those matching the query. Without a prefix, the large
   * rows listed in LARGE_SETTING_PREFIXES (pictures) may be left out: read
   * those one at a time with get().
   */
  getAll(query?: SettingsQuery): Promise<Setting[]>;
  set(key: string, value: string): Promise<Setting>;
  remove(key: string): Promise<boolean>;
  /**
   * Writes the key only if it does not exist yet. True for exactly one caller,
   * across every server copy: the database's unique key decides. For "send
   * this once" and "this person spins once".
   */
  claim(key: string, value: string): Promise<boolean>;
}

/**
 * Spreadsheets uploaded by an admin, such as the Slido export after the
 * event. Uploading again replaces what is there, so a corrected file never
 * doubles up.
 */
export interface ImportRepository {
  replace(
    source: ImportSource,
    sheets: { kind: string; name: string; headers: string[]; rows: string[][] }[],
    meta: { fileName: string; byOperator: string },
  ): Promise<ImportedSheet[]>;
  /** In the order they appeared in the file. */
  list(source: ImportSource): Promise<ImportedSheet[]>;
  clear(source: ImportSource): Promise<number>;
}

/** Lucky draw winners. The store itself refuses anyone who has already won. */
export interface LuckyDrawRepository {
  /** Every winner, in the order they were written: draw by draw, by position. */
  list(): Promise<LuckyDrawWinnerWithAttendee[]>;
  /**
   * Saves one draw. All or nothing: if any of these people has already won
   * (another desk drew them a moment ago), nothing is saved and the answer
   * says so, so the caller can draw again from a fresh pool.
   */
  record(input: {
    drawId: string;
    prize: string;
    byOperator: string;
    attendeeIds: string[];
    /** Only the demo seed passes this. See checkIns.create. */
    at?: string;
  }): Promise<{ ok: true; winners: LuckyDrawWinnerWithAttendee[] } | { ok: false }>;
  /** Takes one winner off the list, for someone who was not in the room. */
  remove(winnerId: string): Promise<boolean>;
  /** Every winner gone, for a rehearsal. */
  clear(): Promise<number>;
}

/**
 * The photo wall. Images are stored through here (today in SQLite), so they
 * can move to approved storage later without any page changing.
 */
export interface PhotoRepository {
  /** Saves a new photo, waiting for approval. */
  add(input: {
    deviceId: string;
    caption: string;
    width: number;
    height: number;
    image: Uint8Array;
    thumbnail: Uint8Array;
    /** Only the demo seed passes this. See checkIns.create. */
    at?: string;
    /** "approved" when the secretariat has switched approval off. */
    status?: PhotoStatus;
  }): Promise<Photo>;
  /** Newest first. Never includes the image bytes. */
  list(status?: PhotoStatus): Promise<Photo[]>;
  countByDevice(deviceId: string): Promise<number>;
  /** The JPEG bytes, full size or the small thumbnail. */
  image(id: string, size: 'full' | 'thumb'): Promise<{ photo: Photo; bytes: Uint8Array } | null>;
  setStatus(ids: string[], status: PhotoStatus, byOperator: string): Promise<number>;
  remove(id: string): Promise<boolean>;
  /** One like per phone per photo. False when this phone had already liked it. */
  like(photoId: string, deviceId: string): Promise<boolean>;
  /** Takes this phone's like back. False when it had not liked it. */
  unlike(photoId: string, deviceId: string): Promise<boolean>;
  /** Likes per photo id, for the photos that have any. */
  likeCounts(): Promise<Map<string, number>>;
  /** The photos this phone has liked. */
  likedBy(deviceId: string): Promise<string[]>;
  /** Every like, with when it was made, for points. */
  allLikes(): Promise<{ photoId: string; deviceId: string; at: string }[]>;
}

/** The backup Q&A (Module 2). */
export interface QuestionRepository {
  add(input: {
    sessionId: string;
    text: string;
    name: string;
    deviceId: string;
    status: QuestionStatus;
    /** Only the demo seed passes this. See checkIns.create. */
    at?: string;
  }): Promise<Question>;
  /** Every question for a session, any status, oldest first, with vote counts. */
  listBySession(sessionId: string): Promise<Question[]>;
  /** For the per phone limit. */
  countByDevice(sessionId: string, deviceId: string): Promise<number>;
  setStatus(id: string, status: QuestionStatus): Promise<boolean>;
  /** Pinning one question unpins any other in the same session. */
  setPinned(id: string, pinned: boolean): Promise<boolean>;
  /** One vote per phone per question. False if this device already voted. */
  vote(questionId: string, deviceId: string): Promise<boolean>;
  /** Which of a session's questions this device has voted for. */
  votedIds(sessionId: string, deviceId: string): Promise<string[]>;
  remove(id: string): Promise<boolean>;
}

/** The backup polls (Module 3). */
export interface PollRepository {
  /** In display order. */
  list(): Promise<Poll[]>;
  get(id: string): Promise<Poll | null>;
  create(input: {
    id?: string;
    question: string;
    kind: PollKind;
    options: string[];
  }): Promise<Poll>;
  /**
   * Changes the wording of a poll that has not been opened yet. Returns false
   * when there is no such poll, or it has been opened before.
   */
  update(
    id: string,
    input: { question: string; kind: PollKind; options: string[] },
  ): Promise<boolean>;
  /** Opening a poll closes whichever was open: one poll at a time. */
  setStatus(id: string, status: PollStatus): Promise<boolean>;
  setRevealed(id: string, revealed: boolean): Promise<boolean>;
  remove(id: string): Promise<boolean>;
  /** One answer per phone per poll. duplicate is true if it already answered. */
  vote(pollId: string, deviceId: string, choices: string[]): Promise<{ duplicate: boolean }>;
  hasVoted(pollId: string, deviceId: string): Promise<boolean>;
  votes(pollId: string): Promise<PollVote[]>;
}

/**
 * What the secretariat did and who is signed in, so two or three desks can
 * see each other. Holds desk labels and plain descriptions only: no names,
 * no attendee details.
 */
export interface ActivityRepository {
  log(operator: string, action: string): Promise<void>;
  /** Newest first. */
  recent(limit?: number): Promise<ActivityEntry[]>;
  /** Records that a desk just opened a page. */
  touch(operator: string, page: string): Promise<void>;
  /** Every desk seen since the given moment, most recent first. */
  seenSince(sinceIso: string): Promise<OperatorPresence[]>;
}

/** Reaction taps during talks. */
export interface ReactionRepository {
  add(input: { sessionId: string; deviceId: string; kind: ReactionKind }): Promise<Reaction>;
  /** Newest last, at most `limit`, for the projector's floating reactions. */
  since(sinceIso: string, limit?: number): Promise<Reaction[]>;
  /** Taps per kind for one talk. */
  totals(sessionId: string): Promise<Record<ReactionKind, number>>;
  /** Each phone that reacted in each talk, once. For points. */
  participation(): Promise<{ sessionId: string; deviceId: string }[]>;
}

/** Comments and take aways on talks. */
export interface CommentRepository {
  add(input: {
    sessionId: string;
    text: string;
    name: string;
    deviceId: string;
    /** Defaults to waiting for approval. */
    status?: CommentStatus;
  }): Promise<Comment>;
  /** With like counts. Every status: callers filter. */
  listBySession(sessionId: string): Promise<Comment[]>;
  /** Approved comments across every talk, for points. */
  listApproved(): Promise<Comment[]>;
  /** Every comment on every talk, newest first, for the secretariat. */
  listAll(): Promise<Comment[]>;
  countByDevice(sessionId: string, deviceId: string): Promise<number>;
  setStatus(id: string, status: CommentStatus): Promise<boolean>;
  remove(id: string): Promise<boolean>;
  /** False when this device already liked it. */
  like(commentId: string, deviceId: string): Promise<boolean>;
  likedIds(sessionId: string, deviceId: string): Promise<string[]>;
  /**
   * Every like on an approved comment, for points. A like has no time of its
   * own, so it carries the comment's: likes come soon after a comment.
   */
  allLikes(): Promise<
    { commentId: string; deviceId: string; sessionId: string; ownerDeviceId: string; at: string }[]
  >;
}

/** A file the secretariat uploaded, without its bytes. */
export type UploadInfo = {
  id: string;
  name: string;
  title: string;
  mime: string;
  sizeBytes: number;
  byOperator: string;
  createdAt: string;
};

/** Posters and PDF handouts the secretariat put up. */
export interface UploadRepository {
  add(input: Omit<UploadInfo, 'createdAt'> & { data: Uint8Array }): Promise<void>;
  /** The file with its bytes, or null. */
  get(id: string): Promise<(UploadInfo & { data: Uint8Array }) | null>;
  /** Newest first, without the bytes. */
  list(): Promise<UploadInfo[]>;
  remove(id: string): Promise<boolean>;
  /** Bytes kept in all, for the storage gauge. */
  totalBytes(): Promise<number>;
}

/** Phones that turned on event alerts (web push). */
export interface PushRepository {
  /**
   * Adds or refreshes a phone. The endpoint is its address. `team` is only
   * changed when it is given, so an attendee sign up does not switch a
   * secretariat phone's team alerts off.
   */
  save(
    input: Omit<PushSubscriptionRecord, 'createdAt' | 'team'> & { team?: boolean },
  ): Promise<void>;
  /** Switches team alerts on or off for one phone. */
  setTeam(endpoint: string, team: boolean): Promise<boolean>;
  get(endpoint: string): Promise<PushSubscriptionRecord | null>;
  remove(endpoint: string): Promise<boolean>;
  list(): Promise<PushSubscriptionRecord[]>;
  count(): Promise<number>;
}

/** Phones signed in as people, for points and the leaderboard. */
export interface PlayerRepository {
  /** Signs this device in as this person, replacing any earlier link. */
  link(deviceId: string, attendeeId: string): Promise<void>;
  unlink(deviceId: string): Promise<void>;
  /** Signs every phone out of the leaderboard. Returns how many were signed in. */
  unlinkAll(): Promise<number>;
  /** Who this device belongs to, or null. */
  ownerOf(deviceId: string): Promise<string | null>;
  links(): Promise<DeviceLink[]>;
}

export interface DataAdapter {
  /** Shown on the admin health page, so it is obvious which store is live. */
  readonly name: string;
  /** Opens the connection and checks the schema is present. */
  init(): Promise<void>;
  healthCheck(): Promise<{ ok: boolean; detail: string }>;
  /** How big the database is, in bytes, or null when it cannot say. */
  databaseBytes(): Promise<number | null>;
  /** Clears every table. Test and demo seeding only. */
  reset(): Promise<void>;
  /**
   * Clears what people DID (check ins, comments, reactions, photos,
   * feedback, lucky draw winners, votes, questions, phone sign ins) and
   * keeps what was SET UP (the attendee list, settings, polls, imports).
   * For wiping test activity before the event.
   */
  clearActivity(options?: { keepPhotos?: boolean }): Promise<void>;
  close(): Promise<void>;

  readonly attendees: AttendeeRepository;
  readonly checkIns: CheckInRepository;
  readonly feedback: FeedbackRepository;
  readonly settings: SettingsRepository;
  readonly imports: ImportRepository;
  readonly luckyDraw: LuckyDrawRepository;
  readonly photos: PhotoRepository;
  readonly questions: QuestionRepository;
  readonly polls: PollRepository;
  readonly activity: ActivityRepository;
  readonly players: PlayerRepository;
  readonly push: PushRepository;
  readonly reactions: ReactionRepository;
  readonly comments: CommentRepository;
  readonly uploads: UploadRepository;
}

/** The value of DATA_ADAPTER in .env.local. */
export const DATA_ADAPTERS = ['sqlite', 'postgres'] as const;
export type DataAdapterName = (typeof DATA_ADAPTERS)[number];
