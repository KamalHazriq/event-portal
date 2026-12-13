# Prompt: new participant video for the Power Summit portal

Copy everything below the line into the AI that will make the video, and
attach the current video (`Power-Summit-2027-participants-9Dec-16x9.mp4`)
and the song file.

---

Make a new video of the Power Summit portal for **participants** (D&I Power
Summit, 14–16 Dec 2026, Wyndham Ion Majestic, Genting Highlands). It shows
only what a participant sees on their phone. The app has changed a lot since
the current video, so record every screen again.

## Keep from the current video
- 16:9, dark navy background with a faint grid, the D&I Power Summit and
  Digital & Information logos top left.
- One phone mockup on the right; on the left a small label with a number
  ("Venue 05") and a two-line headline with one word in teal
  ("Venue info, all in one place.").

## Change
1. **Phone a bit bigger**: about 18% larger than now. At 1080p the screen
   is about 430 × 930 px (now about 365 × 790).
2. **Shorter and faster**: about 60–70 s. Each scene 4–7 s; cut on the beat
   of the song.
3. **New screens only.** The current one shows the old Home ("Power Summit
   2027" hero), old headers and the old Venue page.
4. **Real staff names are fine** on screen. The person signed in is
   **Azlan Bin Ahmad, Chief Digital & Information Officer (CDIO)**: his
   sign in card says "Chief Digital & Information Officer", and his speaker
   card on Opening Remarks says CDIO. Never show a real staff number, the
   event code or the Secretariat PIN.
5. **The ending**: no "Scan the QR". End on the wordmark, "Next S-Curve:
   Perform Today, Transform Tomorrow", 14–16 December 2026, Wyndham Ion
   Majestic, Genting Highlands.
6. Readable text: headline at least 80 px tall at 1080p.

## Scenes (participant pages only)
1. Intro: the splash screen. "Power Summit, all in your pocket."
2. Sign in: type the staff number, "Are you Azlan Bin Ahmad?", Yes.
3. Home: happening now, next, the poll card, "Did you know", Who's here.
4. Agenda: Day 1 timeline, then Day 2.
5. Session page: Opening Remarks, Azlan bin Ahmad (CDIO), time left,
   "Open the slides".
6. Venue Info: photo slider, Getting Around, **EV charging**.
7. Poll: tick two answers, send.
8. Comment: write a comment on the talk, post.
9. Photo wall: share a photo with a caption.
10. Points: My points, then the leaderboard podium.
11. Install: "Add to Home Screen" in 4 s (reuse from the current video).
12. End card.

Leave out: the Speakers page, the big screen, Live control and anything in
the Secretariat.

## Music
Use only the song file I give you, which I have the rights to use. Music
about -14 LUFS, fade out over the end card.

## Exports
1920 × 1080, H.264 + AAC, 30 fps. Optional 1080 × 1920 version for phones.

## If you record from the code
Repo `KamalHazriq/event-portal`. Read `CLAUDE.md` first. Record on a local
build with sqlite, never on powersummit.my or the Neon database. Seed the
staff list from `config/attendees.csv` (git-ignored, ask the organiser), then
`scripts/seed-demo.ts` for activity. Start the app as `CLAUDE.md` says, with
`ALLOW_TIME_OVERRIDE=true` and `?now=2026-12-14T14:20` (Opening Remarks is
happening). Hide the yellow "Test clock" notice before recording.
