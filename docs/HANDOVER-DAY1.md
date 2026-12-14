# Handover: Day 1 of the event (14 Dec 2026)

For the next AI assistant on this repo. Read `CLAUDE.md` first (hard rules,
checks, layout), then this file. The event is live: 14 to 16 Dec 2026,
66 attendees, https://powersummit.my.

## How the organiser works with you

- Replies short and plain. They test on a real iPhone and the projector
  laptop and send screenshots.
- They will send a list of bugs and improvements after Day 1, marked
  **Urgent** (fix before Day 2) or **Later** (after the event). Fix the
  urgent ones as one batch, test, deploy once, then send a short report.
- "Do not break anything" and "do not fix anything else": keep every change
  to what was asked. New features need a yes first (rule 9); small fixes
  they ask for go straight in.
- Never change live data. Tell them which Secretariat page to use.
- Never write the event code, admin PIN, Wi-Fi password or database
  details into any file. The repo is public.

## Release routine used all event

1. `npx prettier --write src tests`, `npx tsc --noEmit`,
   `npx eslint src tests --quiet`, then the vitest command from `CLAUDE.md`
   (639 tests at the end of Day 1).
2. End-to-end run with the fake clock (one command):

   ```sh
   fuser -k 3200/tcp; rm -f e2e.db; export DEV_FAKE_NOW=2026-12-13T21:00 \
     DATABASE_URL=file:./e2e.db DATABASE_URL_UNPOOLED=file:./e2e.db DATA_ADAPTER=sqlite \
     PHOTO_STORAGE=database AWS_ACCESS_KEY_ID= AWS_SECRET_ACCESS_KEY= AWS_S3_BUCKET= \
     && npx prisma db push && npm run db:seed && npm run build \
     && npx playwright test -c pw-sandbox.config.ts --trace off --reporter=line \
        --timeout 60000 --project=phone --project=desktop
   ```

   Normal result: **236 passed, 33 skipped, 1 failed**. The one failure,
   `schedule.spec.ts:191` (test clock), is expected under the fake clock.
   After changes to shared switches or the photo wall, also run
   `--no-deps --project=shared-switches --project=photo-wall --workers=1`.
   Run `wipe` alone with `--workers=1`: it clashes with test mode in
   parallel.

3. `git checkout -- AGENTS.md`, commit, push the working branch, then
   `git fetch origin main && git merge origin/main` and push to `main`.
   Another session may have pushed to `main` (it did on Day 1): merge,
   never force.
4. Watch the "App Hosting - Rollout" check until `completed success`.

To check a change by hand: build, seed the sqlite file with `tsx` and
`getData()` (write a throwaway script in the repo root, run it, delete it),
start `next start -p 3200` with `EVENT_CONFIG_PATH=config/event.test.json
ALLOW_TIME_OVERRIDE=true ADMIN_PIN=246810`, sign in at `/admin/sign-in`
with Playwright, then look. The big screen view setting key is
`bigscreen.view`.

## What changed on Day 1 (all live)

- **Home, Who's Here:** "Arrived today" counts participants only (not the
  secretariat), to match the participant total
  (`src/modules/look/who-server.ts`). The kiosk and arrivals screen still
  count everyone.
- **Big screen comments** (`CommentsView` in
  `src/modules/big-screen/components/ScreenViews.tsx`):
  - No QR code: only the speaker faces the screen.
  - The list look shows **every** approved comment for the talk, newest
    first, on one page that scrolls. The projector laptop mirrors to the
    projector, so the person there scrolls.
  - `ScrollAnywhere.tsx` makes the mouse wheel anywhere on the page and the
    keys (arrows, Page Up/Down, Space, Home, End) scroll the list with no
    click, also in browser full screen (F11).
  - The bubbles look still shows 5 at a time.
- **Stage control → Comments → "On the screen"**
  (`src/app/(admin)/admin/big-screen/page.tsx`, `commentScreenControl` in
  `src/modules/big-screen/actions.ts`): every comment has **Show on
  screen**, which puts that one comment up large. **Back to all comments**
  returns to the list. Back/Next show only for the bubbles look. Settings
  keys `comments.screenPage` and `comments.screenSpotlight`; choosing a new
  talk resets both. Logic: `pickScreenComments` and `clampCommentPage` in
  `src/modules/talk/logic.ts` (unit tested).
- **Live preview off on phones** (`ScaledPreview.tsx`): the preview loads the
  whole projector page in an iframe, which ran an iPhone out of memory
  (Safari: "A problem repeatedly occurred"). Under 768 px wide it starts
  off; a button turns it on. Laptops unchanged. Also covers the side screen
  tab.
- Earlier on 13 to 14 Dec: photos fade in only once fully loaded, the
  slideshow preloads the next photo, the photo zip streams (Cloud Run cuts
  responses over 32 MB) and has a parts-of-35 fallback, Venue info groups of
  1, 2 or 4 tiles use two columns, the alerts text no longer promises talk
  reminders. Another session moved the storage budget to 5 GB
  (`DB_LIMIT_MB=5120`) after the Neon upgrade.

## Live settings the organiser chose (do not change in code)

- Talk reminders 10 minutes before talks: **off** (timer on stage).
  Feedback nudges, announcements and timed polls stay on.
- Door gift stock set in the Secretariat; changing the dropdown adjusts
  stock by itself.
- Points: check-in 10 per day and on time 5 stay as they are. The
  secretariat earn points and show on the leaderboard; the Secretariat tick
  only leaves them out of the Who's Here count.
- Live control is run by hand: Auto follows printed times; **Hold here**
  (shown only while a session is on) then **Start next** or **Back to
  auto**.
- Neon is on the paid Launch plan. Cloud Scheduler `portal-reminders` runs
  every minute.

## Screens

- Projector: `/screen` (15 views), controlled from Stage control, Primary
  screen tab (`/admin/big-screen`).
- Side TV: `/screen/side` (10 views, one or rotating), Stage control, Side
  screen tab (`/admin/big-screen?screen=side`).
- Both need a Secretariat sign in in the same browser, then F11.

## Still to do

- The organiser's Day 1 list of bugs and improvements: pending, they will
  send it.
- 17 Dec or later: ask before setting `runConfig.minInstances` back to `0`
  in `apphosting.yaml`. After downloads, suggest moving Neon back to the
  free plan.
- After the event: download the final report and all photos, then ask
  whether to clear photos and slides from the database.
