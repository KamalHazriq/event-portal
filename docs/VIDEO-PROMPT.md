# Prompt: new hype video for the Power Summit portal

Copy everything below the line into a new Claude Code session on the repo
`KamalHazriq/event-portal`, and attach the current video
(`Power-Summit-2027-participants-9Dec-16x9.mp4`) and the song file.

---

Make a new hype video for the Power Summit portal (D&I Power Summit,
14–16 Dec 2026, Wyndham Ion Majestic, Genting Highlands). The app has
changed a lot since the current video, so record every clip again.

## Read first
- `CLAUDE.md`, then `AGENTS.md`. Follow their hard rules.
- The video folder is on branch `claude/wizardly-galileo-cg2epm`, not on
  `main`. Read `video-studio/README.md` and `video-studio/08-project/brief.md`.
  Copy the folder to your working branch. Media files stay git-ignored.
  Brand assets: `video-studio/07-brand-assets/`.

## What the current video does (keep the good, fix the rest)
It is 16:9, 2 min 33 s. Each scene is a dark navy grid background with the
D&I Power Summit and Digital & Information logos top left, a small label and
a two-line headline on the left ("Check in every day. Come early.", "See the
agenda.", "Every tap counts."), and one phone mockup on the right.

Keep:
- The dark navy look, the headline style with one highlighted word, the
  label above each headline, and the logos.

Fix:
1. **Too long and too slow.** Hype cut: 45–60 s. Each shot 1.5–4 s, cut on
   the beat. The current scenes sit still for 6–10 s.
2. **The phone is too small** (about a fifth of the frame) with a lot of
   empty space. Make the phone 2–3 times bigger, zoom into the part that
   matters, and use motion: slide in, scroll, tap ripples, quick zooms.
3. **Out of date screens.** It shows the old Home hero ("Power Summit
   2027"), old headers and the old Venue page. Record all of it again from
   today's app.
4. **Real names on screen.** The kiosk, sign in and leaderboard show real
   staff names. Use only seeded fake names. Never show the event code, the
   Secretariat PIN or real attendee names.
5. **The install section is about 35 s.** In the hype cut, cut it to one
   quick 4 s beat ("Add it to your home screen"), or leave it out.
6. **Points table is too dense.** Show 3 rows and the podium, not 9 rows.
7. **The ending** ("Scan the QR") shows no QR. End on the event wordmark,
   dates, venue and tagline "Next S-Curve: Perform Today, Transform
   Tomorrow". No call to action.
8. **Small text.** Captions must be readable on a phone: headline at least
   64 px tall at 1080p.

Missing features to add (new since the current video):
- Splash screen, Speakers page (portrait cards), session page with time
  left and speaker cards, "Open the slides", Venue Info photo slider,
  dining and EV charging, "Did you know" facts, "Who's here", live polls,
  comments shown on the big screen, leaderboard podium, photo wall, lucky
  draw and name picker on the projector, Live control.

## Safety rules
- Record on a **local** build with sqlite and seeded test data. Never
  record against powersummit.my or the Neon database. Change no live data.
- Use the real event text (`EVENT_CONFIG_PATH=config/event.json`) so names,
  dates, venue and tagline are right; seed fake people and fake points.
- Start the app as in `CLAUDE.md` ("To look at pages locally"), with
  `ALLOW_TIME_OVERRIDE=true` so `?now=` can show event-day moments.

## Music
- Use only the audio file I give you, which I have the rights to use.
  Do not download music from YouTube or anywhere else.
- No file yet? Cut to a silent track at 120–128 BPM and tell me where to
  drop the song; then re-cut to its beat.
- Find the beats with ffmpeg or a small script, and put the big cuts on
  the downbeats. Music loudness about -14 LUFS, fade out at the end.

## Clips to record (Playwright video, 1170×2532 phone at 3x, or 390×844)
1. Splash playing through.
2. Home: now and next, shortcuts, "Did you know", "Who's here".
3. Agenda timeline, then a session page: time left, speakers, slides.
4. Speakers page.
5. Venue Info: photo slider, dining, EV charging.
6. A talk: comment, a live poll.
7. Check-in at the desk and the door gift spin (fake name).
8. Photo wall: post a photo, likes.
9. My points, then the podium with "You" highlighted.
10. Big screen at 1920×1080: countdown, comments with the corner QR,
    photo wall, lucky draw, podium.
11. Live control (Secretariat, desktop): Start next.

## Structure (about 55 s)
- 0–4 s: logo sting and "Power Summit, all in your pocket."
- 4–40 s: fast feature beats in groups: Arrive (check in, door gift),
  Plan (Home, agenda, speakers, venue), Join in (polls, comments, photos),
  Win (points, podium), On the big screen.
- 40–50 s: big screen montage at full frame, the energy peak.
- 50–55 s: outro card.

## Exports
- `09-exports/16x9-event-screen/` 1920×1080, and
  `09-exports/9x16-vertical/` 1080×1920 for phones.
- H.264 + AAC, 30 fps.

## Before you build
Show me the storyboard first: shot order, seconds per shot and caption
text. Wait for my OK (CLAUDE.md rule 9). Then record, edit, and send me
both exports and a few still frames. Do not commit the video files.
