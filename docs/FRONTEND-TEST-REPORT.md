# Front-end test report, 13 Dec 2026

Tested on a local copy (sqlite, demo data, the real `config/event.json`,
the clock set to Tue 15 Dec 10:20 am) at commit `63790f6`. The live site and
the production database were not touched.

**Result: no broken pages, no script errors, no failed requests, and every
use-case test passes.** What remains are 8 small colour-contrast problems and
2 Secretariat pages that scroll sideways at 320 px. None blocks the event.

## What was tested

### 1. Every page, every role (automatic crawl)

`scripts/frontend-audit.cjs` opened every page it could reach by following
links, as three roles:

| Role                    | Pages | Widths and themes                         |
| ----------------------- | ----- | ----------------------------------------- |
| Guest (not signed in)   | 9     | 375 px dark                               |
| Attendee (staff D10012) | 70    | 375 px dark, 320 px dark, 375 px light    |
| Secretariat (admin PIN) | 110   | 1280 px dark, 1280 px light, 320 px light |

549 page visits in all. On each it checked the HTTP status, console errors,
page script errors, failed requests, sideways scrolling, and axe-core
accessibility rules for WCAG 2.0, 2.1 and 2.2 A and AA.

Then it clicked **every button that is not a submit button** (tabs, toggles,
stars, folds, menus, show-more, copy, etc.) on all 180 attendee and
Secretariat pages, 257 clicks in all, watching for script errors after each.
Confirm dialogs were dismissed, so nothing destructive ran.

### 2. Every use case (the browser test suite)

`npx playwright test`: **262 passed, 0 failed, 31 skipped**. The 31 are
skipped on purpose: tests that change shared state run once, in the desktop
browser only. The suite runs on a phone-sized and a desktop browser.

| Area                                                                                                                                                                                        | Tests | Covers                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Check-in (`check-in`, `kiosk`, `offline-checkin`, `desk-browse`)                                                                                                                            | 24    | QR links, desk camera and typed staff number, kiosk, offline queue, early/late, already checked in                                                                             |
| Agenda and sessions (`schedule`, `agenda-search`, `my-agenda`, `speakers`)                                                                                                                  | 17    | Day tabs, live now, parallel breakouts, search, favourites, session page, speakers, 375 px layout                                                                              |
| Talk (`talk`, `backup-qa-polls`)                                                                                                                                                            | 9     | Reactions, comments with approval and likes, quick starts, double-tap sends once, backup Q&A and polls                                                                         |
| Feedback (`feedback`)                                                                                                                                                                       | 11    | Session and event forms, stars, one answer per person, results                                                                                                                 |
| Big screen and stage (`big-screen`, `stage`, `screen-readable`, `name-picker`, `lucky-draw`, `podium-and-plan`)                                                                             | 18    | Every screen view, readable at 1080p and 4K, cues, side screen, draws, name picker                                                                                             |
| Photos (`photos`, `photo-wall`)                                                                                                                                                             | 5     | Upload, approval, wall, likes, per-day filter, download                                                                                                                        |
| Points (`leaderboard`, `bonus-points`, `door-gift`)                                                                                                                                         | 8     | Join with staff number, points, leaderboard, bonus with confirm, door gift claim and stock                                                                                     |
| Secretariat (`admin-menu`, `admin-shut`, `admins`, `attendees`, `content-editor`, `announcements`, `reports`, `insights`, `checklist`, `test-mode`, `device-check`, `name-tags`, `batch-c`) | 50    | Sign-in with PIN, menu, shutting features, admins, attendees, agenda and event info editors, announcements and talk reminders, Excel and summary reports, checklist, test mode |
| Portal look (`look`, `splash`, `loader`, `install`, `offline`, `info`, `committees-guide`, `accessibility`)                                                                                 | 21    | Portal styles, splash, loaders, add to home screen, offline page, venue info, guide, axe on key pages                                                                          |

### 3. By hand

- Favourites: star two sessions on Day 2, open Favourites, unstar one. Works,
  no errors. (The crawl reported timeouts here only because the list shrinks
  while it clicks. That is a fault in the crawl script, not the app.)
- The new loading screen, light and dark, on a slowed page change.

## Problems found

### A. Colour contrast below WCAG AA (4.5:1 for small text)

Found by axe. Text is readable but fails the AA ratio. Fix by darkening the
text colour or lightening the background in the theme named.

| #   | Where                                                                | Theme          | Text                       | Colours (ratio)                                                     | Likely source                                                                                                                                                     |
| --- | -------------------------------------------------------------------- | -------------- | -------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | Home, "A poll is open" card                                          | dark           | "A poll is open"           | `#e7f0fe` on `#0f6bf5` (4.11)                                       | `opacity-90` on the kicker, `src/modules/look/RuledHome.tsx` line 507. Remove the opacity.                                                                        |
| A2  | Home, session type label "Breakout"                                  | light          | Breakout                   | `#188189` on `#dcf4f6` (4.03)                                       | `.type-breakout` colour mix in `src/app/styles/widgets.css` (around line 568). Light mode needs a darker `--type` text.                                           |
| A3  | Home, session type label "Break"                                     | light          | Break                      | `#9e7629` on `#f8eacf` (3.47)                                       | `.type-break` in `src/app/styles/widgets.css` (around line 577), same fix. Check all `.type-*` chips in light mode.                                               |
| A4  | My points, "Arrived: +10" chip                                       | light          | Arrived: +10               | `#0b5fe0` on `#d0e1f4` (4.22)                                       | Point chips in `src/app/(portal)/me/page.tsx` (primary on primary/15).                                                                                            |
| A5  | My points, "Arrived early: +15" chip                                 | light          | Arrived early: +15         | `#1b784b` on `#d3e5de` (4.18)                                       | Same file, `bg-success/15` chip.                                                                                                                                  |
| A6  | Live control, finished sessions                                      | dark and light | "9:00 am"                  | dark `#5a7175` on `#0a161a` (3.54); light `#91a3a6` on white (2.62) | `opacity-60` on done rows, `src/app/(admin)/admin/live/page.tsx` line 242. Use `text-ink-soft` without opacity, or a strike-through, instead.                     |
| A7  | Secretariat Agenda, session times                                    | light          | "9:30 am to 12:30 pm"      | `#6b8488` on `#fdfefe` (3.93)                                       | `text-ink-soft` in the light Secretariat theme is too light on white. Darken `--c-text-muted` for the admin light theme; this likely affects other grey text too. |
| A8  | Status chips: Feedback "Open", Polls "Live" / "Ready", Q&A "Waiting" | light          | Open, Live, Ready, Waiting | `#1b784b` on `#ddebe4` (4.45); `#975c07` on `#efe7da` (4.44)        | `bg-success/15` and `bg-warning/15` chips. Only just under; darken the text one step.                                                                             |

### B. Sideways scrolling at 320 px

| #   | Page                                                       | Overflow | Cause                                                                                                                                                                     |
| --- | ---------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | Secretariat → Points (`/admin/points`)                     | 12 px    | Two labelled number inputs sit side by side, `src/app/(admin)/admin/points/page.tsx` around line 254. Let the row wrap (`flex-wrap`) or give the inputs `min-w-0 w-full`. |
| B2  | Secretariat → Reports → Summary (`/admin/reports/summary`) | 19 px    | The table (`table.mt-1 w-full border-collapse`) is wider than the screen. Wrap it in `overflow-x-auto`. This page is mainly for printing, so it is low priority.          |

### C. Not a problem

- `/committees` returns 404. That is intended: `features.committees` is
  `false` in `config/event.json`, and nothing links to it.

## Not covered here (needs real devices or the venue)

- Real phones: iPhone Safari and Android Chrome, push alerts on each, add to
  home screen. Use the Secretariat test plan (`/admin/test-plan`) and
  `docs/DEVICE-TESTS.md`.
- The desk camera scanning real QR codes in hall lighting.
- The projector and side screen at the venue, and the hotel Wi-Fi.
- The live database under real load. Never load-test production.

## How to run it again

```sh
fuser -k 3200/tcp; rm -f audit.db
export DATABASE_URL=file:./audit.db DATABASE_URL_UNPOOLED=file:./audit.db DATA_ADAPTER=sqlite \
  PHOTO_STORAGE=database AWS_ACCESS_KEY_ID= AWS_SECRET_ACCESS_KEY= AWS_S3_BUCKET= \
  EVENT_CONFIG_PATH=config/event.json
npx prisma db push && npm run db:seed && npm run demo:seed && npm run build
ALLOW_TIME_OVERRIDE=true DEV_FAKE_NOW=2026-12-15T10:20 ADMIN_PIN=246810 npx next start -p 3200 &
node scripts/frontend-audit.cjs audit.json   # about 25 minutes
```

In a cloud container add `CHROMIUM_PATH=/opt/pw-browsers/chromium`. Make
sure `.env.local` is not present or is overridden, as above: `demo:seed`
reads it. `audit.db` is git-ignored.
