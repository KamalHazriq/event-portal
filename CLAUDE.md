# Notes for AI assistants: Power Summit portal

Written for Claude, but they apply to any AI assistant (Codex, Cursor,
Copilot, Gemini and others) working on this repo.

Read this first, then `docs/HANDOVER-DAY1.md` (the event is live: latest
state and how to work with the organiser), `AGENTS.md`, `docs/HANDOVER-DEC.md` (status and the
organiser's to-do list), `docs/ARCHITECTURE.md` and `docs/DEPLOYING.md`.

## What this is

- A Next.js 16 portal for the D&I Power Summit, 14–16 Dec 2026, Genting
  Highlands. About 400 staff use it on their phones. The organisers run it
  from the Secretariat pages (`/admin`). A projector shows `/screen`.
- Live at **https://powersummit.my**. The old Firebase address
  (`portal--powersummit-7d255.asia-southeast1.hosted.app`) sends pages on to
  it with a 308, but answers `/api/*` itself for the reminder job.
- Hosting: Firebase App Hosting, backend `portal`, Google Cloud project
  `powersummit-7d255`. Database: Neon Postgres (project `power-summit`).
- **Deploy = push to `main`.** Also push the working branch if the session
  has one. Watch the "App Hosting - Rollout" check on the commit:
  `gh api repos/KamalHazriq/event-portal/commits/<sha>/check-runs`.

## Hard rules

1. The repo is **public**. Never commit passwords, connection strings, API
   keys, the cron secret, the admin PIN or the event code. Real attendee
   names stay in the git-ignored `config/attendees.csv`.
2. **Never** run tests, seeds or scripts against the Neon production
   database. All local work uses sqlite (overrides below). Don't ask for the
   production database password.
3. Don't change live data yourself. Tell the organiser which Secretariat
   page to use.
4. `.env.local` (on the organiser's machine) points at Neon, so every local
   command must override `DATABASE_URL` and friends.
5. Next.js 16 is newer than your training. Read `node_modules/next/dist/docs/`
   before writing Next code.
6. Don't commit `AGENTS.md`: run `git checkout -- AGENTS.md` before each commit.
7. Plain, clear English in code comments, UI text and commit messages.
   Keep chat replies short.
8. WCAG 2.2 AA. Every page must work at 320 px wide.
9. The organiser likes to confirm new features before you build them. Small
   fixes they ask for can go straight in.

The event code and admin PIN are only given in chat for live checks. Don't
write them into files.

## Checks for every change

```sh
npx prettier --write src tests
npx tsc --noEmit
npx eslint src tests --quiet
DATABASE_URL=file:./test.db DATABASE_URL_UNPOOLED=file:./test.db DATA_ADAPTER=sqlite npx vitest run
```

Full end-to-end run on a fresh sqlite file (port 3200, test config
`config/event.test.json`, admin PIN for tests `246810`):

```sh
fuser -k 3200/tcp; rm -f e2e.db
export DATABASE_URL=file:./e2e.db DATABASE_URL_UNPOOLED=file:./e2e.db DATA_ADAPTER=sqlite \
  PHOTO_STORAGE=database AWS_ACCESS_KEY_ID= AWS_SECRET_ACCESS_KEY= AWS_S3_BUCKET=
npx prisma db push && npm run db:seed && npm run build
npx playwright test -c pw-sandbox.config.ts --trace off --reporter=line
```

In a cloud container, create the untracked `pw-sandbox.config.ts` first
(add it to `.git/info/exclude`):

```ts
import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig({
  ...base,
  workers: 3,
  timeout: 60_000,
  reporter: 'line',
  use: {
    ...base.use,
    trace: 'off',
    launchOptions: { executablePath: '/opt/pw-browsers/chromium' },
  },
});
```

Last green run (12 Dec 2026): 623 unit tests; 264 end-to-end passed,
33 skipped.

To look at pages locally with the real event file, start the built app with
the same sqlite variables plus
`EVENT_CONFIG_PATH=config/event.json ALLOW_TIME_OVERRIDE=true ADMIN_PIN=246810 npx next start -p 3200`.
`?now=` and `DEV_FAKE_NOW` only work in a production build when
`ALLOW_TIME_OVERRIDE=true`. For one-off data scripts use `tsx` with
`getData()` from `src/lib/data`; plain node with Prisma fails.

## How the code is laid out

- `src/app` route groups: `(portal)` attendees, `(gate)` event code and
  staff number, `(admin)` Secretariat, `(kiosk)` check-in desk, `(screen)`
  projector and side screens. `src/modules/<feature>` holds logic
  (`logic.ts`, unit tested), server code (`server.ts`, `actions.ts`) and
  components.
- Event content lives in `config/event.json`. Edits made in the Secretariat
  are stored in the database and merged over it (`src/lib/config-overlay.ts`).
  Settings are a key–value store: `getData().settings` (get, set, claim,
  remove).
- Sqlite locally, Postgres in production (`prisma/schema.prisma` and
  `prisma/postgres/`). Photos and uploads are stored in Postgres
  (`PHOTO_STORAGE=database`), about 2–3 MB per photo since 15 Dec (sharp
  photos; `PHOTO_QUALITY=standard` goes back to about 0.7 MB).
- Every minute a Cloud Scheduler job (`portal-reminders`, `* * 13-16 12 *`,
  Asia/Kuala_Lumpur) calls `/api/cron/reminders`. It sends talk reminders
  10 minutes before each talk, feedback nudges, scheduled announcements and
  timed polls. See `docs/CRON.md`. The projector and Live control pages
  also run the same step, as a backup.
- `src/components/FormLoader.tsx` stops double sends on every form.
- `loading.tsx` in the portal routes shows a page-shaped placeholder
  (`src/components/PageLoading.tsx`): soft grey blocks, a small gold
  hexagon beside the title block and a thin gold bar along the top. It
  fades in after 200 ms, so fast pages show nothing. Styles are
  `.page-loading`, `.skeleton`, `.page-loading-hex` and `.page-loading-bar`
  in `src/app/styles/attendee.css`; the hexagon stands still when the phone
  asks for reduced motion. The bigger hex loader (`HexLoader`) is kept for
  sending forms. Don't use `<Link prefetch>` on
  personal pages: a prefetched copy is kept for 5 minutes and showed
  outdated points.

## Recent work (newest first)

- Upload many at once (24 Dec): Event info → Resources, first box. Choose
  every poster and slides PDF in one go; `src/modules/uploads/plan.ts`
  matches each to its session by file name, a person checks the list, and
  the files go up one by one through `/api/uploads` (JSON reply). Several
  PDFs for one session go under Resources. Also fixed: files uploaded under
  Resources showed as "Coming soon".
- Every Secretariat page follows Overview (22 Dec): the shared pieces are in
  `src/components/admin` (`StatRow` number boxes, `FoldCard`, `GoldIcon`,
  `AdminPageHeader`) and `fileClass` for file boxes. Results come first and
  rare or risky tools are folded. `eventIsOver()` in `src/lib/event-over.ts`
  switches the wording and folds from the day after the last one. Clear
  everything except photos is on Admins → Resets and the Test plan, no
  longer on Photos. After the event the pages in `EVENT_ONLY`
  (`src/components/admin-pages.ts`) leave the menu and are listed on
  Overview → Event-day pages, ready for the next event. Keep help text to
  one short line.
- Overview after the event (22 Dec): from the day after the last one
  (`over` in `src/app/(admin)/admin/page.tsx`) the big buttons become
  Reports, Feedback, Photos and so on; the closing controls and event-day
  pages fold away. Face search got a progress bar, a queue and Save all.
- Face search (21–22 Dec, on for the live portal, secretariat only since
  22 Dec, see `src/modules/faces/access.ts`): Photo wall → "Find
  photos of me". The server reads faces with AuraFace (Apache 2.0, 261 MB,
  downloaded at build time by `scripts/download-face-model.mjs`), so the
  server has 2 GB of memory. The selfie is sent, read in memory and thrown
  away. "Might be you" shows the 12 closest first, and "This is me" adds a
  photo to Save all (kept on that page only). See `docs/FACE-SEARCH.md`.
- After the event (17 Dec): Home shows hero, recaps, "That is a wrap", the
  summit in numbers (`src/modules/look/HomeNumbers.tsx`, the projector's
  look in a blue band), Who's here,
  then the rest; colours alternate blue, dark, blue, dark. No "has ended" bar on every page and no blue feedback card
  (the feedback pop up stays). Overview → Final leaderboard keeps the
  standings as revealed (`points.final`, saved at each freeze and kept after
  unfreezing, or rebuilt for a time with `computeLiveScoreboard({ asOf })`)
  and a switch (`points.finalShown`) shows the full list to everyone, with
  "Find me in the list". Photo wall: day chips (All, Day 0 to 3) and
  Instagram-style comments (`PhotoComments.tsx`: a bottom sheet on phones,
  photo and comments side by side on laptops; posts with fetch, JSON reply). Agenda (Secretariat) has a one-press Reveal for mystery
  speakers. The projector keeps a recent count of the numbers in memory
  (`eventNumbersSoon`).
- Points (15 Dec): feedback 10, every session comment 8 (no limit per
  talk), poll 5, photo 5, photo comment 3, like 1, check in 10; on time,
  questions and reactions are 0 and left off every list (`earns()`).
  Agenda marks finished talks this person has not rated in gold
  ("Not rated yet · +10", `src/modules/feedback/unrated.ts`).
- Day 2 morning (15 Dec): Recap page (`/recap`) shows each session's
  summary poster (upload per session: Agenda or Event info → "A session's
  summary poster"); Home has a "See Day 1 recap" button under the hero,
  the agenda before Who's here, no Venue info card and no "Arrived today";
  Speakers lists today first; photo sharer names are hidden unless Stage
  control → Most liked photos → "Show the names" (`photos.names`, the
  secretariat Photos page always shows them). Phones: no blur on the
  bottom bar or photo like buttons, looping hero/now animations stand
  still below 1024 px, and the tapped tab shows its dot at once
  (`useLinkStatus`), after reports of stuck taps on Xiaomi and Samsung.

- Day 2 batch (14 Dec night): a popup asks people to turn on alerts (iPhone:
  Add to Home Screen first), at most once a day; Save photo button; names of
  who shared each photo (wall, viewer, big screen); "Top 3" photo layout on
  the big screen (most liked, per day); poll alerts open the poll; Home
  "Rate this talk" card for 2 hours after a talk; announcement as a slim bar
  under the Home hero; soft length warnings (announcements past 200,
  captions past 120, captions up to 500); points: photos +5, likes +1 and
  photo comments +1, all with no daily limit (`DAILY_LIMITS` in
  `src/modules/points/logic.ts` can bring one back); finished sessions stay
  in the agenda, shown as Finished, instead of folding away; no QR on the
  leaderboard screen; sharp photos in the database.

- Day 1 (14 Dec): big screen comments show every comment on one page that
  the projector laptop scrolls (wheel or keys, also in full screen), no QR;
  Stage control can show one comment large; the live preview starts off on
  phones; Home "Arrived today" leaves out the secretariat. Details in
  `docs/HANDOVER-DAY1.md`.
- Office laptops whose web filter isolates powersummit.my open
  `https://portal--powersummit-7d255.asia-southeast1.hosted.app/laptop` once;
  a cookie (`ep-stay`) then keeps that browser on the Firebase address
  (`src/lib/canonical-host.ts`). Phones are still sent on. The sign in page
  now says a sign in lasts until the end of the last event day.
- Server error alerts: every server error logs one ERROR line for Google
  Cloud (`docs/ERROR-ALERTS.md`) and shows on the Overview page, with a
  test button. Links to Venue, Speakers and Resources prefetch the whole
  page (`src/lib/prefetch.ts`); never add personal pages there.
- Page changes show a calm placeholder with a small gold hexagon and a thin
  gold bar instead of a centred loader.
- Slides: upload a PDF per session in Agenda (Secretariat). It shows as
  "Open the slides" on the session page.
- Big screen comments and questions use a small corner QR. The Questions
  screen is only offered when backup Q&A is on.
- Name picker screen clears each time it is opened. Photo wall moves faster
  through bursts. Table tents have fold lines. Agenda type filter chips were
  removed, the search stays.
- Automatic talk reminders never cover a banner a person posted.
- Send-once forms. Session page shows time left and speaker cards.
- Splash screen, Speakers page, powersummit.my domain, minInstances 1.

## What to improve next

`docs/FRONTEND-TEST-REPORT.md` (13 Dec): every page, button and submit button
tested; nothing open. Re-run `scripts/frontend-audit.cjs` after design
changes and `scripts/frontend-submit-audit.cjs` after form changes (local
throwaway database only).

Ideas, in order of value. Ask the organiser before building any of them
(rule 9). Before the event, prefer small, low-risk changes.

### Before the event (13 Dec)

1. **Check the reminder job runs.** Google Cloud console → Cloud Scheduler →
   `portal-reminders` should show a successful run each minute from 13 Dec.
   Without it, talk reminders, feedback nudges, scheduled announcements and
   timed polls only go out while the projector or Live control is open.
2. **Load the final agenda, then re-check the 10-minute talk reminders.**
   Only types talk, panel and breakout get one
   (`src/modules/announce/talk-soon.ts`). Check the ice-breaker and any new
   session types behave as the organiser expects. This was put off until
   the new agenda is in.
3. **Storage.** Done: Neon is on the paid Launch plan (14 Dec), which bills
   storage per GB. `DB_LIMIT_MB` in `apphosting.yaml` is 5120, so the
   Overview page measures use against 5 GB (about 7,000 photos). Photos
   are about 2–3 MB each since 15 Dec (about 2,000 photos) and slide PDFs up to 8 MB, all in Postgres.
4. **A short load test against a copy, never production.** `npm run
load:test` and `npm run load:social` exist; run them against a local
   build or a Neon branch made for it.

### During the event

5. ~~Error alerts~~ and 6. ~~faster first tap on shared pages~~: done
   12 Dec. The organiser still sets up the email alert once
   (`docs/ERROR-ALERTS.md`).

### After the event

7. Set `runConfig.minInstances` back to `0` (ask first, from 17 Dec).
8. Download the final report and all photos, then ask whether to clear
   photos and slides from the database to free storage.
9. For the next event, follow `docs/REUSING.md`: the event lives in
   `config/event.json`, so most changes are content, not code.

## Dates to remember

- **Sun 13 Dec night**, after the rehearsal: the organiser clears practice
  data, then turns test mode off (Secretariat).
- **Thu 17 Dec**: ask the organiser before setting `runConfig.minInstances`
  back to `0` in `apphosting.yaml` (commit, push to `main`).
