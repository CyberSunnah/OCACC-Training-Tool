# OCACC Training Tool

A static dispatch trainer for Ottawa Paramedic Services / Ottawa
Communication Centre (OCACC) trainees, with a CT (Call Taking) Training
section built on verified Ottawa geography.

**Training only.** Nothing in this tool connects to a live CAD, radio
system, or dispatch system. All incidents, units, and calls are training
data stored only in the browser for the session.

## Pages

| Page | What it does |
|---|---|
| `index.html` | Home — CT Training, Incident / Regional / Alpha Fundamentals, Incident / Regional / Alpha Scenarios |
| `ct-training.html` | CT Training: geography drill in 4 modes (Full Eval Practice, Study & Learn, Multiple Choice, Full Map Matching), a call-taking address drill, and a CALLTAKER intake pane |
| `fundamentals/incident.html` | Inform CAD Basics: PowerLine trainer, unit lifecycle, scoring, geography quiz, 10-2000 radio simulator |
| `fundamentals/regional.html` | SDG & Prescott-Russell: coverage map, roads quiz, deployment planner |
| `fundamentals/alpha.html` | Ottawa wards: coverage map, roads quiz, deployment planner |
| `cad/incident.html` | Multi-pane simulated CAD — Ottawa |
| `cad/regional.html` | Multi-pane simulated CAD — SDG & Prescott-Russell |
| `cad/alpha.html` | Multi-pane simulated CAD — Ottawa wards |

Every simulated CAD page has 3 PowerLines, Units / Pending / Low Acuity
panes, Assigned / SCAD / CALLTAKER tabs, a Leaflet map, scenario buttons,
and a status bar computed from live state.

## Data

- Geography — `data/geo-data.js`: **70 entries** — 38 neighbourhoods,
  22 landmarks, 7 rural towns, 3 roadways — each with name, major
  intersection, lat/lng, and polygon (45) or polyline (3) where present.
  No locations were invented.
- Incident CAD — units 4110, 4127, 4145, 4243; incidents #540
  (164 Glamorgan Dr, 19004 Heart Problem) and #357 (2 Paul Metivier,
  13A01 Diabetic Problem); hospitals Montfort / Ottawa General / CHEO;
  the talkgroup list; PowerLine commands; the unit lifecycle
  AVA → NTF → ENR → STG → ARR → PTC → DPT → ARD → TOC → AVA.
- Regional / Alpha — Regional: 22 bases, sectors 1–4 + SDG, with the
  7 rural towns as map markers. Alpha: 57 markers, 6 Ottawa sectors
  (West, West Central, North, South, East Central, East), with the
  38 neighbourhoods as map markers. Regional and Alpha scenario
  incidents are training scenarios built on verified geo-data
  intersections (Rockland, Casselman, Cornwall, Kanata, Barrhaven,
  Orléans). Base coordinates were not available, so no base locations
  were invented — the maps show the verified places instead.
- PPS audio: no audio file is available, so the PPS control is disabled.

## Stack

Plain HTML / CSS / JS — **no build step, no framework, no npm install.**
Leaflet 1.9.4 via CDN. Shared code lives in `assets/js/common.js`;
page logic in `assets/js/ct-training.js`, `fundamentals.js`, and
`cad.js`. Code follows Ibrahim's rule: industry standards, with
comments explaining functions, variables, and decisions.

## Run locally

```bash
cd OCACC-Training-Tool
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy

- **GitHub Pages:** push this folder to a repo, then Settings → Pages →
  Deploy from branch → `main`, root folder.
- **Netlify Drop:** drag this folder onto https://app.netlify.com/drop.

No secrets, no backend, no build command — the site is static files.

## Test results (v1.1 polish, local — 2026-12-11)

- `node --check` on all 6 JS files (`data/*.js`, `assets/js/*.js`): **all pass**.
- Served with `python3 -m http.server` and fetched every page and asset:
  **16/16 returned HTTP 200**, and every local `src`/`href` in every HTML
  file resolves to an existing file.
- jsdom smoke check: **63/63 checks passed**, with real Leaflet 1.9.4 loaded
  from the CDN. Covered: geo data = 70 entries (38/22/7/3), all 4 CT drill
  modes incl. Matching (6 letters), address drill, CALLTAKER intake
  (CT-1001), PowerLine NTF/ENR + bad-command scoring, Stages close/reopen,
  simulated-only 10-2000, ENP deployment, all 3 CADs with distinct datasets
  (incident 540/541, regional 601/603, alpha 701/703), status-bar counts
  matching the panes, scenario buttons, tabs, the disabled PPS control,
  the live notifications line, and a sweep confirming no explanatory /
  placeholder copy remains in the UI.
- **Not yet verified in a real browser** (no browser on this VM): visual
  map rendering, tile loading on the user's network, and the narrow-width
  stacked layout should get one live look before showing the training team.
  The CSS breakpoints are in place (`@media 1100px / 900px / 560px`).

## Later

- **Randomized dispatcher events** (planned, not built yet): randomized
  training events for dispatcher training — random addresses, priorities,
  and incident types. To be looked at when Ibrahim starts dispatch training.
- **Expand the simulated CAD:** more scenarios, timed calls, scoring per
  scenario, PPS audio once a file exists.
- Bring the finished tool to the training team for new dispatchers
  (the geo tool's original purpose), keeping it separate from the
  eventual full CAD project.
