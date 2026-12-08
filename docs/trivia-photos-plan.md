# Did you know: photos for every fact (plan)

Run this on a computer that can open unsplash.com in a normal browser or
download from it (the cloud sandbox is blocked by Unsplash's bot check).

## Rules

- Only photos marked **Free to use under the Unsplash License**. Skip any
  marked **Unsplash+** (paid).
- No people's faces where avoidable, no brand logos, no text in the photo.
- Landscape, at least 1200 px wide.

## Steps

1. For each row below, search Unsplash with the search term and pick one
   free photo. Note its page link and photographer (for our records only;
   the licence needs no credit).
2. Download, then make a 1200 x 800 WebP of about 150 KB or less:
   `npx sharp-cli -i in.jpg -o public/trivia/<file>.webp resize 1200 800 --fit cover --quality 72`
   (or any editor: crop 3:2, export WebP).
3. Save it as `public/trivia/<file>.webp` (lower case, hyphens).
4. In `src/modules/trivia/facts.ts`, add `image: '/trivia/<file>.webp'` to
   that fact. The secretariat's photo list (`FACT_PHOTOS`) picks it up by
   itself.
5. Keep a list of page links and photographers in
   `public/trivia/CREDITS.md`.
6. Check Home on a phone and a laptop, run the usual checks, push.

Note: if the secretariat has saved its own list at /admin/facts, that list
wins. Its rows keep the photo they had; pick the new photos in each row's
Photo menu, or press "Use the built-in facts again".

## One photo per fact

Several facts share a theme; reuse a photo there only if the search finds
nothing better.

| # | Topic | Fact (short) | Search term | File |
|---|-------|--------------|-------------|------|
| 1 | Malaysia | 70% renewable capacity by 2050 | malaysia solar farm / kuala lumpur skyline | malaysia-renewables |
| 2 | Data centres | Data centre power to double by 2030 | data center server racks | data-centre-racks |
| 3 | Grid | Virtual power plants | house solar roof battery | virtual-power-plant |
| 4 | EVs | Vehicle-to-grid | electric car charging | ev-charging |
| 5 | Grid | Grid digital twins | control room screens | digital-twin |
| 6 | AI | AI weather forecasts for solar and wind | wind turbine storm clouds | ai-weather |
| 7 | Field work | Drones inspect power lines | drone power lines | drone-inspection |
| 8 | Grid | Self-healing grids | transmission towers sunset | self-healing-grid |
| 9 | Fusion | ITER fusion experiment | plasma glow | fusion-plasma |
| 10 | Nuclear | Small modular reactors | nuclear power plant | small-reactor |
| 11 | Batteries | Sodium-ion batteries | sea salt / battery cells | sodium-ion |
| 12 | Batteries | Solid-state batteries | battery cell close up | solid-state-battery |
| 13 | Storage | Iron-air batteries | rusty iron texture | iron-air |
| 14 | Solar | Perovskite tandem cells | solar cell close up | perovskite-solar |
| 15 | Solar | Floating solar | floating solar lake | floating-solar |
| 16 | Hydrogen | Green hydrogen | hydrogen tank / steel mill | green-hydrogen |
| 17 | Space | Space solar power | satellite earth orbit | space-solar |
| 18 | Cables | Superconducting cables | power cables underground | superconducting-cable |
| 19 | EVs | Roads that charge cars | highway night traffic | charging-road |
| 20 | Energy trading | Peer-to-peer power trading | suburban rooftops solar | p2p-trading |
| 21 | Robots | Robot dogs patrol substations | quadruped robot | substation-robot |
| 22 | AI | Agentic AI | ai abstract network | agentic-ai |
| 23 | AI | AI copilots for field crews | engineer tablet field | field-copilot |
| 24 | Networks | 6G around 2030 | telecom tower antenna | 6g-tower |
| 25 | Networks | Edge computing | small server cabinet / cell tower | edge-computing |
| 26 | Security | Grids protected like banks | cybersecurity lock code | grid-security |
| 27 | Tech | Brain-computer interfaces | brain illustration neurons | brain-computer |
| 28 | Market outlook | IT spend US$6.15 trillion | stock chart screen | it-spending |
| 29 | Data centres | Data centre spend up 32% | data center aisle lights | data-centre-spend |
| 30 | Market outlook | Software spend up 15% | code on screen | software-spend |
| 31 | Market outlook | IT services ~US$1.9 trillion | team meeting laptops | it-services |
| 32 | Data sovereignty | Data kept onshore | data center building exterior | data-sovereignty |
| 33 | Risk | Geopolitical energy shocks | oil tanker / gas pipeline | energy-risk |
| 34 | AI | Predict, create, act | robot hand / ai chip | ai-stages |
| 35 | AI | Human in / on the loop | person laptop dashboard | human-in-loop |
| 36 | Security | AI agents find software flaws | hacker code dark screen | ai-defenders |
| 37 | Market outlook | Memory chip prices up | memory chip ram | memory-chips |

## Done when

- 37 WebP files in `public/trivia/`, each under ~150 KB (about 5 MB total).
- Every fact in `facts.ts` has an `image`.
- CREDITS.md lists each photo's Unsplash link and photographer.
- Home shows the photo beside the fact on a laptop and above it on a phone.
