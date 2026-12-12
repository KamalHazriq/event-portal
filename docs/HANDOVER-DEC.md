# Handover plan: last stretch before Power Summit (14–16 Dec 2026)

Written 11 Dec 2026 so work can continue from another machine or session.
Read `CLAUDE.md` at the repo root first (rules, checks, layout, recent
work), then this, then `AGENTS.md`, `docs/RUNNING.md` and `docs/DEPLOYING.md`.

## Status on 12 Dec 2026

- Sections 1–3 below (splash, speakers page, powersummit.my) are **done and
  live**. They are kept as a record.
- Slides can now be uploaded as a PDF per session in Agenda, so the
  "Slide links" row in section 4 can be done by the organiser directly.
- Still open: the new agenda, hotel info, speaker details, removing
  absentees (all need input from the organiser), and the account items in
  section 4 (Neon upgrade, Google Cloud budget, checking the Cloud Scheduler
  job runs).
- Ideas for what to improve next are in `CLAUDE.md` → "What to improve next".
- The live checklist artifact linked in section 4 belongs to the original
  Claude account, so another account can't open it. Section 4 lists the
  same items.

## Ground rules (keep)

- The repo is public. No secrets, connection strings, PINs or the event code
  in the repo. Real attendee names stay in the git-ignored `config/attendees.csv`.
- Never test against the production database (Neon). `.env.local` points at
  it, so always run locally with the sqlite overrides below.
- Don't commit `AGENTS.md` (`git checkout -- AGENTS.md` before committing).
- Deploy = push to `main`. Firebase App Hosting rolls it out; check the
  "App Hosting - Rollout" check run on the commit.

### Checks for every change

```sh
npx prettier --write src tests
npx tsc --noEmit
npx eslint src tests --quiet
DATABASE_URL=file:./test.db DATABASE_URL_UNPOOLED=file:./test.db DATA_ADAPTER=sqlite npx vitest run
# Full end-to-end on a fresh database (the file is ./e2e.db at the repo root)
fuser -k 3200/tcp; rm -f e2e.db && export DATABASE_URL=file:./e2e.db DATABASE_URL_UNPOOLED=file:./e2e.db DATA_ADAPTER=sqlite \
  && npx prisma db push && npm run db:seed && npm run build \
  && npx playwright test -c pw-sandbox.config.ts --trace off
fuser -k 3200/tcp
```

Last green run: 614 unit tests, 262 end-to-end tests (12 Dec 2026).

## Already scheduled

- **Done early, Sat 12 Dec**: `minInstances: 1` is set in `apphosting.yaml` and
  deployed, so the server never sleeps during testing and the event. If the
  13 Dec reminder still fires, there is nothing to do.
- **Thu 17 Dec 10:07 MYT**: ask before setting it back to `0`.

Reminders for these were set in the original Claude account only. From any
other account, do them by hand: edit `runConfig.minInstances` in `apphosting.yaml`, commit, push to `main`.

---

## 1. Splash screen (boss liked GridTech's)

Reference: gridtech.com.my shows a branded splash (pylons drawing in, logo,
tagline, dates, "Energising the grid…") for about 3 s while its slow Google
Apps Script content loads behind it. Ours is fast, so the splash is purely
brand, and it must never slow anyone down.

Build:

- A client component, e.g. `src/components/Splash.tsx`, mounted once in the
  portal layout `src/app/(portal)/layout.tsx`.
- Content: the event mark (`public/branding/event-mark*.webp`) animating in
  (draw or fade and scale), the event name, the tagline from config, and
  "14–16 Dec 2026 · <venue>" from `config.event`. Gold `#E2A93B` / `#F7D57A`
  on the portal's dark ground, matching the participant style.
- Timing: about 1.8–2.2 s, then fade out. Tap or any key skips it.
- Shows once per browser session (`sessionStorage` flag, wrapped in
  try/catch). Not on every navigation.
- Rendered over the page, which loads underneath, so it adds no wait.
- `prefers-reduced-motion`: show the still logo briefly with no animation.
- Never on `/welcome`, `/c/...` (check-in links), the staff-number sign-in,
  `/screen` (big screen) or any `/admin` page.
- Optional: a Secretariat toggle (setting key such as `look.splash`, on by
  default) so it can be switched off on the day.
- Tests: an e2e test that it shows on first visit to `/`, disappears by
  itself, does not show again on the next page, and does not show on
  `/welcome`. The existing e2e suite should not be slowed: set the
  sessionStorage flag in the test fixtures (`tests/e2e/as-attendee.ts`) or
  skip the splash when `navigator.webdriver` is true.

## 2. Speakers page (boss liked GridTech's)

Data already exists: `config.speakers` in `config/event.json`
(`id, name, title, organisation, bio, photoPath?`; schema `SpeakerSchema` in
`src/lib/event-schema.ts`). Sessions reference speakers by id. **Most entries
are placeholders today** (CDIO, Head SPTX, SGM, SBI, domain leads,
secretariat, facilitators; only one has a bio), so the page must look good
with only a name and title.

Build:

- `src/app/(portal)/speakers/page.tsx`: one card per speaker with a photo
  (or initials on a gold disc), name, title, organisation, a short bio
  (expand for longer) and their session(s) with time and day, linking to
  `/session/<id>`.
- `src/app/(portal)/speakers/[id]/page.tsx` (optional) or anchors `#<id>`.
- Session pages link each speaker name to their card.
- Entry points: a "Speakers" tile or link on Home, and a link at the top of
  Agenda. Don't add a bottom-tab item (the tab bar is full).
- Hide speakers with no session (secretariat or facilitators) or group them
  under "Hosts" at the end.
- Secretariat editor: Event info gets a "Speakers" tab with name, title,
  organisation, bio and a photo upload, saved through the config overlay
  (`src/lib/config-overlay.ts`, add `speakers` like `departments`). Photos
  are stored like uploads (`/files/<id>`, `src/modules/uploads`); allow
  JPEG, PNG and WEBP up to 8 MB, and shrink to about 600 px on upload if
  easy. Extend `SpeakerSchema.photoPath` to accept `/files/...`.
- Add the page to the checklist steps (`src/modules/checklist/steps.ts`) and
  the admin page index (`src/components/admin-pages.ts`) for the editor.
- Tests: unit tests for overlay merge; e2e that `/speakers` lists a seeded
  speaker with their session and that an edit in the Secretariat shows up.

**Needed from the organiser:** for each speaker the full name, title,
organisation, a photo (square, at least 600 px) and 1–2 lines of bio.

## 3. powersummit.my domain

**Done (12 Dec).** Bought at Exabytes, DNS in the Exabytes DNS Manager
(A 35.219.201.33, the Firebase TXT and the _acme-challenge CNAME), connected
in App Hosting. `PORTAL_URL` and `event.portalUrl` are `https://powersummit.my`;
the old Firebase address sends pages on with a 308 (`src/lib/canonical-host.ts`),
but answers `/api/*` directly for the reminder job. The notes below are the
original plan.

Not hard. About 30 minutes of clicks plus waiting for DNS and the certificate.

Organiser:

1. Buy `powersummit.my` from a .my registrar (Exabytes, Shinjiru,
   IPServerOne and others; roughly RM60–150 a year; may ask for MyKad).
   **Buy by Sat 12 Dec** so a slow certificate (up to 24 h) is still fine.
2. Firebase console → App Hosting → backend `portal` → Settings → Domains →
   Add custom domain → `powersummit.my` (and `www.powersummit.my`, set to
   redirect to the bare domain).
3. Copy the DNS records Firebase shows (A record(s) and a TXT record) into the
   registrar's DNS page. Remove any parking A or AAAA records the registrar
   added.
4. Wait until Firebase shows the domain as connected with a certificate.

Then in code:

- `apphosting.yaml`: set `PORTAL_URL` to `https://powersummit.my`. Every new
  QR code, the big screen, push links and the photo share link use it.
- `src/proxy.ts`: if the request host is the old
  `portal--powersummit-7d255.asia-southeast1.hosted.app`, return a 308
  redirect to the same path and query on `https://powersummit.my`. Keep the
  old address working through this redirect, because **the printed table
  tents carry QR codes to the old address**. Skip the redirect for
  `/api/cron/*` if any scheduler calls the old host.
- Cookies are per domain, so anyone who tested on the old address enters
  the event code or staff number once more. That is fine before the event.
- Readiness check (`src/modules/readiness/logic.ts`) already warns when
  `portalUrl` is unset; it should stay quiet.
- Set `event.shortUrl` to `powersummit.my` for printing on slides.
- Test: build locally with `PORTAL_URL=https://powersummit.my` and check
  that QR images encode it; unit test for the host-redirect helper.
- After deploy: open `powersummit.my` on a phone and scan a table tent QR
  to confirm it lands on powersummit.my.

## 4. The organiser's to-do list

Live checklist (private artifact, ticks saved):
https://claude.ai/artifact/GTyWGYzvTggjJ7bgfHnyqC

Done: table tents printed, no name tags needed, app admin handed over,
photo wall per-day filter and download, Did you know Excel download, DDAI in
demo data, dinner confirmed, Morning wellness is Zumba.

### Claude can do once given the input

| Item                                       | Input needed                        | Where it goes                                                                    |
| ------------------------------------------ | ----------------------------------- | -------------------------------------------------------------------------------- |
| New agenda                                 | The final agenda                    | `config/event.json` days/sessions, or the Agenda editor                          |
| Slide links                                | A link per session                  | Session `slidesUrl` via the Agenda editor (links only; slides are sensitive)     |
| Hotel info: fire exits, clinic, floor plan | The hotel's sheet or photos         | Venue Info (`config.info`)                                                       |
| Remove absentees                           | Staff numbers                       | Secretariat → Attendees (live data: do it in the app, not in code)               |
| Speaker details                            | See section 2                       | Speakers editor                                                                  |
| DDAI live check                            | Look at Who's here on the live site | If it still says DAX: Event info → Departments, or the Excel's Department column |

### Only the organiser can do (accounts and physical checks)

- **Neon**: upgrade to Launch, set the autoscaling maximum to 2 CU (Console →
  the branch's compute → Edit compute), and set a spending notification
  (Billing → spending limit; it alerts by email at 80% and 100% but does not
  stop usage).
- **Google Cloud**: Billing → Budgets & alerts → a budget (e.g. RM50) with
  email alerts.
- **Video**: decide what plays and when.
- **Run-through on real devices**: test plan on a phone; projector on
  `/screen` with label `screen`; desk camera check-in; Live control (Hold
  here, Start next, Back to auto); photo wall day buttons and download.
- **Night before (Sun 13 Dec)**: Secretariat → clear practice data, then
  turn test mode off.
- **Each day**: Live control, approve photos and comments, upload summary
  posters, evening Excel report and that day's photos zip.
- **After**: final report, all photos zip, let the server sleep again.

## Suggested order

1. Splash screen and Speakers page; deploy with screenshots.
2. Domain bought; once Firebase connects it, switch `PORTAL_URL` and add
   the redirect.
3. Fill in agenda, slide links, hotel info and speaker details as they come.
4. Sunday: server awake (scheduled), run-through, night-before cleanup.
