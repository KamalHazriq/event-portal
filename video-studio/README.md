# Video Studio: Power Summit portal showcase

Working folder for the app showcase and demo video (60–90 s).
Media files stay out of git (see `.gitignore`); only the folder layout, notes and logos are tracked.

**Never put the event code or the secretariat PIN in any clip, caption, file name or screenshot.** If one shows on screen, blur it.

## Folders

| Folder | What goes in it |
|---|---|
| `01-phone-clips/iphone-safari/` | Real iPhone screen recordings of the install flow |
| `01-phone-clips/android-chrome/` | Real Android screen recordings of the install flow |
| `02-screen-recordings/` | App screen clips at phone size (390×844), one per feature |
| `03-b-roll/` | Phones in hand, name tag QR scan, venue, people |
| `04-voice-over/` | Voice-over takes, if any |
| `05-music-sfx/` | Music bed, tap / whoosh / "installed" sounds (licensed) |
| `06-references/` | Downloaded reference videos (for study only, not reused) |
| `07-brand-assets/` | Event wordmark, D logo, app icon, org logo (dark versions) |
| `08-project/` | ChatCut project files, storyboard, captions |
| `09-exports/9x16-vertical/` | Final vertical cut, for phones |
| `09-exports/16x9-event-screen/` | Final landscape cut, for the event screen |

## File names

`<section>-<feature>-<take>.mp4`, for example `install-iphone-03-add-to-home-t2.mp4`, `feature-04-leaderboard-t1.mp4`.
No codes or PINs in names.

## Shot list

### Install demo (the main part, filmed on real phones)

**iPhone, Safari** → `01-phone-clips/iphone-safari/`
1. `install-iphone-01-open-link` – open the portal link
2. `install-iphone-02-share` – tap **Share** (square with arrow, bottom centre)
3. `install-iphone-03-add-to-home` – scroll, tap **Add to Home Screen**, then **Add**
4. `install-iphone-04-open-icon` – open the app from its new icon (needed for alerts on iPhone)

**Android, Chrome** → `01-phone-clips/android-chrome/`
1. `install-android-01-open-link` – open the portal link
2. `install-android-02-install` – tap the app's **Install** button, or ⋮ → **Install app** / **Add to Home screen**
3. `install-android-03-open-icon` – open the app from its icon

Tips: turn on Do Not Disturb, full battery, clean home screen, hold each final state for 2 s.

### Feature clips, 5–8 s each → `02-screen-recordings/`

1. `feature-01-scan-home` – scan name tag QR → home with the "Today" strip (now / next)
2. `feature-02-agenda` – agenda → a session page
3. `feature-03-checkin` – check-in at the desk and on the kiosk, Early/Late tag
4. `feature-04-points-leaderboard` – my points → leaderboard with "You" highlighted
5. `feature-05-photo-wall` – photo wall with likes
6. `feature-06-poll-qa` – live poll and Q&A
7. `feature-07-big-screen` – countdown, lucky draw, podium, riddle screensaver
8. `feature-08-stage-control` – MC / floor manager runs the big screen with **Next cue**

Live site is **browse only**: no check-ins, votes, posts, likes or setting changes.

## Video plan

1. **Hook, 3 s:** "Your whole summit, in your pocket."
2. **Feature montage:** fast cuts through 1–8, one short caption each.
3. **Install demo:** slower, big numbered steps. iPhone first, then Android.
4. **End card:** portal link + QR to it + "Scan your name tag to start".

Exports: 9:16 (phones) and 16:9 (event screen).

## Brand kit (from `config/event.json`, dark theme)

| Use | Hex |
|---|---|
| Background | `#04090B` |
| Surface | `#0A161A` / `#0F2329` |
| Border | `#1C3A42` |
| Text | `#EAF4F3` |
| Muted text | `#8FAEB2` |
| Buttons & links (logo blue) | `#0F6BF5` |
| Teal accent | `#2FB5C9` |
| Live / highlight | `#FF8A4C` |
| Success | `#3DD68C` |

Font: Telegraf if installed, else Segoe UI / Arial / Helvetica (clean sans).

Event: **Power Summit**, 14–16 December 2026, Wyndham Ion Majestic, Genting Highlands.
Tagline: "Next S-Curve: Perform Today, Transform Tomorrow".
Portal: https://portal--powersummit-7d255.asia-southeast1.hosted.app

## Reference videos (style inspiration, not to copy)

1. https://www.youtube.com/watch?v=P4g1_g0ESOk
2. https://www.youtube.com/watch?v=wwIt5ZvROrs
3. https://www.youtube.com/watch?v=ZK-rNEhJIDs
4. https://www.youtube.com/watch?v=d9mWh03Z0SA
5. https://www.youtube.com/watch?v=uwAnvbtIjrg
6. https://www.youtube.com/watch?v=samaSr6cmLU
7. https://www.youtube.com/watch?v=SgmuplXU2iY

Study each for: the first-3-second hook, cut speed, caption style, music and sound effects.
Download into `06-references/` on the desktop (e.g. `yt-dlp -o "06-references/%(id)s.%(ext)s" <url>`).
