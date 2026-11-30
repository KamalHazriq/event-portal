# Real device tests

About 30 minutes with two or three people. Do it on the live site, with test
mode on, a few days before the event, and again on the morning of Day 1 for
the projector, the kiosk tablet and the desk phones.

Write down anything that fails with the device, the browser version and a
screenshot, and send it to whoever looks after the code.

**Before you start**

- Test mode on (Admin → Admins). It shows the test tools, and "Clear test
  data" on Admin → Test plan tidies up afterwards.
- Use a test name from the list, or add one on the desk, not a real attendee.
- Have the event code and PIN to hand. They are not in this file on purpose.

**Devices to cover**

| Who | Device | Browser |
|---|---|---|
| Attendee | An iPhone on iOS 16.4 or later | Safari |
| Attendee | An Android phone | Chrome |
| Desk | A phone used at the registration desk | Chrome or Safari |
| Kiosk | The tablet on the stand | Chrome |
| Projector | The laptop on the projector | Chrome or Edge |
| MC | The MC or floor manager's phone | Any |

On each secretariat device, also open **Admin → Device check**: it tests the
camera, full screen, alerts and the screen size, and says what is wrong.

---

## 1. Attendee: iPhone (Safari) — 8 minutes

| # | Do this | Expect |
|---|---|---|
| 1 | Scan the QR on a test name tag with the Camera app | The portal opens. No error about the event code. |
| 2 | Type the test name, "That is me", "Yes, that is me" | Back on the home page, signed in. |
| 3 | Agenda → star two sessions → "Favourites" | The two starred sessions are listed. |
| 4 | Open a session during its time | "Ask on Slido" and the code, reactions, comment box, "Rate this session". |
| 5 | Tap a reaction | The count goes up. With the projector on "Now and next", it floats up there. |
| 6 | Photos → "Choose or take photos" → take one, add a caption, send | "Sent, waiting for approval". |
| 7 | Share → Add to Home Screen → Add, then open it from the new icon | It opens full screen, still signed in. |
| 8 | From the icon: "Turn on alerts" → Allow | "Event alerts are on for this device." |
| 9 | Desk sends a test announcement to Everyone (Admin → Announce) | The alert arrives on the lock screen, and tapping it opens the portal. |
| 10 | Turn on Airplane mode, open Agenda | The last copy of the agenda shows instead of an error. Turn Airplane mode off. |

## 2. Attendee: Android (Chrome) — 6 minutes

| # | Do this | Expect |
|---|---|---|
| 1 | Steps 1 to 6 above | Same results. |
| 2 | Chrome menu → "Install app" (or Add to Home screen) | The icon appears; it opens full screen. |
| 3 | "Turn on alerts" → Allow, then the desk sends a test announcement | The alert arrives, and tapping it opens the portal. |
| 4 | Leaderboard and My points | Your test name shows with "You", and its points. |

## 3. Screen readers — 6 minutes

On the iPhone turn on **VoiceOver** (Settings → Accessibility → VoiceOver, or
triple click the side button if set up). On Android turn on **TalkBack**
(Settings → Accessibility → TalkBack). Swipe right to move, double tap to
press.

| # | Page | Expect |
|---|---|---|
| 1 | Welcome | The name box is read with its label, "Find me" as a button, and each match as "That is me: <name>". |
| 2 | Home | "Happening now" is read before the session title; the bottom tabs read as links with names. |
| 3 | Agenda | Each day tab says which day is selected; each star says which session it stars. |
| 4 | Session | Reactions read as "Applause, 3 so far" and so on; the comment box has a label. |
| 5 | Rate this session | The stars read as 1 to 5 with a choice made; "Send feedback" is a button. |

Also try the phone's largest text size (Settings → Display / Accessibility →
Larger Text) on Home and Agenda: nothing should be cut off or overlap.

## 4. Desk phone — 4 minutes

| # | Do this | Expect |
|---|---|---|
| 1 | `/admin/sign-in`: desk name + PIN | The dashboard opens. |
| 2 | Desk → "Use the camera" → allow the camera, scan a test tag | "Checked in", the counter goes up, the door gift dialog opens if gifts are on. |
| 3 | Scan the business card in the TNB app | The right person checks in. |
| 4 | Search a name → "Check in", then Undo | Both work, and the counter follows. |
| 5 | Scroll down the desk page | Only the tab row stays at the top. |

## 5. Kiosk tablet — 3 minutes

| # | Do this | Expect |
|---|---|---|
| 1 | Open the kiosk from the desk ("Long queue? Add a self check in kiosk") | "Check yourself in" fills the screen. |
| 2 | "Start the camera" → allow → hold up a business card | "Welcome, <name>!" |
| 3 | "No card? Type your name" | The name search works with the on-screen keyboard. |
| 4 | Try to leave the kiosk to an admin page | It asks for the PIN. |

## 6. Projector laptop and MC phone — 3 minutes

| # | Do this | Expect |
|---|---|---|
| 1 | On the projector laptop open `/screen`, go full screen (F11) | The welcome view with a QR big enough to scan from the back of the room. |
| 2 | From the back of the room, scan that QR with a phone | It opens the portal. |
| 3 | On the MC phone: Stage control → "Next cue" | The projector changes within about 4 seconds. |
| 4 | On a laptop: Stage control, press → and ← (or a clicker) | The cues move on and back. |
| 5 | Leave the projector on for 10 minutes | It is still showing and updating, and the screen does not sleep. |

---

## Afterwards

- Admin → Test plan → "Clear test data" at the bottom of the page. Read what it
  clears before you confirm.
- Turn test mode off before the event (Admin → Admins).
