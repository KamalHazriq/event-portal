# Running this portal for another event

The portal is built so that a town hall next March, or next year's summit, is a
config change rather than a code change.

## The easy way: Secretariat → Set up an event (no code)

1. **Download the Excel file**, filled with the current event (to change
   what is new) or empty. It has a sheet each for Event, Agenda, Speakers,
   Participants and Resources, and a first sheet that explains how to fill
   it in.
2. Information in Word, a PDF or an email? **Copy the AI prompt** on the
   page into ChatGPT, Claude or Copilot, paste the information under it,
   and paste the tables it gives back into the matching sheets.
3. **Upload** the file. A preview shows the days and sessions, and lists
   problems by sheet and row ("Agenda, row 12: ends before it starts").
4. **Confirm** (only on a portal that allows it, see below). The new event
   replaces that portal's details, agenda, speakers and resources.
   Participants are added or updated by staff number. **Undo the setup**
   goes back to the event file.

## A new event on its own portal (the summit stays live)

The organiser wants each event kept (20 Dec 2026): powersummit.my keeps the
D&I Power Summit 2026 as it is, and a new event runs on a portal of its own.
Confirm on Set up an event is therefore **locked** unless the deployment
sets `ALLOW_EVENT_SETUP=true`. powersummit.my does not set it, so there the
page only previews a file.

For each new event, a developer:

1. Makes a new database: a new Neon project (or a new database in the
   current project). Never reuse the summit's.
2. Makes a second Firebase App Hosting backend from the same repository
   (for example `portal-townhall`), with its own `apphosting.<name>.yaml`
   for the settings that differ: `DATABASE_URL` and `DATABASE_URL_UNPOOLED`
   (as secrets), `ALLOW_EVENT_SETUP=true`, a new admin PIN and event code
   (as secrets).
3. Gives it its own address, for example `townhall.powersummit.my`.
4. Runs `npx prisma db push` once against the new database.

Then the organiser signs in there and uses Set up an event: download the
empty file, fill it in, upload, confirm. The summit portal and its data are
not touched. Each extra portal adds its own hosting and database cost;
`minInstances: 0` keeps an idle one cheap.

Afterwards: speaker photos and slides on Agenda, Know before you go on
Event info, the logo and colours in `config/event.json` (code).

How it works: the setup is stored in the database as one more layer over
`config/event.json` (`setup` in `src/lib/config-overlay.ts`), checked
against the same rules as the file. The reader is
`src/modules/setup/logic.ts`; it accepts dates and times the ways people
type them, and Excel's own date numbers.

## Starting a new event: the reset (a plan, not built yet)

Not needed while each event has its own portal (above). On a portal that
is reused, Set up an event does **not** clear the last event's activity: photos,
comments, feedback, poll answers, points, check-ins and alerts stay in the
database. The organiser asked (20 Dec 2026) for the reset to stay a plan
until it is agreed. When built, it should go in this order:

1. **Back up first, every time.** One button that saves, before anything
   is cleared:
   - the Excel report (every sheet, as Reports → Download Excel);
   - every approved photo, as files (Reports → Save all photos to a
     folder) or as the zip parts;
   - the uploaded files (slides, posters) and the current settings, as a
     zip.
   The reset stays locked until the backup has finished on this desk.
2. **Show what will go**, with counts: photos, comments, feedback, poll
   answers, points and bonus, check-ins, door gifts, lucky draw winners,
   alert sign-ups, phone sign-ins.
3. **Choose what to keep**: the participant list (often the same staff),
   the secretariat list, uploaded speaker photos.
4. **Type a confirm word** (as Clear test data does today) and clear in
   one go, logged on the Admins page.
5. **Never on an event day**: refused while any check-in for a configured
   day exists, like removing everyone on the Attendees page.

Until then, a developer can do the same on a Neon branch copy, never on
production without a backup (CLAUDE.md, hard rule 2).

## The developer way

1. Copy `config/event.json` and edit it.
2. Put the new attendee list in `config/attendees.csv`.
3. Run `npm run db:reset`.

That is it for the schedule, the resources, the branding and the Slido link.

## What to change in event.json

| Section              | What it controls                                                       |
| -------------------- | ---------------------------------------------------------------------- |
| `event`              | Name, dates, venue, time zone, the one portal URL behind every QR code |
| `branding`           | Logo, font, brand colours, and the light and dark themes               |
| `features`           | Which modules are switched on for this event                           |
| `integrations.slido` | The Slido link and code, or turn it off entirely                       |
| `days`               | The agenda. Each day has a date, a label and its sessions              |
| `speakers`           | Everyone a session can point at, by id                                 |
| `resources`          | The take away links                                                    |
| `surprise`           | The countdown target and its label, or leave it out                    |

Save the file and refresh the browser. If anything is wrong, the portal lists
each problem in plain English with the field name, and the rules are in
`src/lib/event-schema.ts`.

## Pointing at a different config file

To keep several events side by side, set this in `.env.local`:

```
EVENT_CONFIG_PATH=config/town-hall-2027.json
ATTENDEES_CSV_PATH=config/town-hall-2027.csv
```

Both files can live outside the repository if you prefer, using a full path.

## Switching modules on and off

`features` in the config decides what exists. A small town hall might want:

```json
"features": {
  "schedule": true,
  "resources": true,
  "checkIn": true,
  "feedback": true,
  "bigScreen": false,
  "qa": false,
  "polls": false
}
```

Anything switched off does not appear in the navigation and its pages return
"not found". Only switch on a module that has actually been built; the flags
for unbuilt modules are there so the config does not need changing later.

## Theming it

The look is not fixed. `branding.themes.light` and `branding.themes.dark` are
colour tokens, and every screen uses them. To match a new event's slide deck,
change the hex values and nothing else.

`branding.defaultTheme` sets what phones use and `branding.bigScreenTheme` sets
what the projector uses, so the ballroom screen can run dark while phones run
light.

## What is not config

Anything that changes the behaviour of a module rather than its content. If a
new event needs per session check in, or a different feedback question set,
that is code. The config deliberately does not try to be a form builder.
