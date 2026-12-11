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
| `dispatch-sim.html` | Dispatch Sim: timed assignment game — random units at posts / mobile to posts, calls drop at random intervals, priorities, and places; coverage per post |

Every simulated CAD page has 3 PowerLines, Units / Pending / Lower
Priority panes, Assigned / SCAD / CALLTAKER tabs, a Leaflet map, scenario buttons,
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

## Dispatch Sim

`dispatch-sim.html` — press Start, get a random crew of PTU (BLS) / ATU
(ALS) units, some at posts and some mobile to a post, then calls drop at
random intervals, priorities, and places.

- **Difficulties:** Easy — 8 calls, 45–75s between calls, 6–8 units.
  Medium — 10 calls, 25–45s, 5–6 units. Hard — 12 calls, 10–25s, 4–5
  units, sometimes back to back.
- **Assign:** `NTF <unit> <call>` (numbers only work, e.g. `NTF 4115 801`).
  Then drive the unit through the call lifecycle, one step at a time:
  `ENR` (en route) → `ARR` (arrived on scene) → `DPT` (departed scene)
  → `ARD` (arrived at destination) → `TOC` (transport complete, call
  done, unit available). A wrong step is an error that names the step
  the unit actually needs next. `AVA <unit>` frees a unit now (its call
  goes back to Pending if unfinished). `BSE <unit>` puts an available
  unit at base — still available for redirect and still counting for
  coverage at its post. Lifecycle order and the BSE meaning come from
  the colleague tool's StatusDrill / UnitQueue (reference only): BSE
  sits with AVA, NTF, ENR, STG, AP, ENP and LA as the statuses most
  available for redirect.
- **Coverage:** `ENP <unit> <post>` moves an available unit to a post
  (KAN, BAR, ORL, CEN, WST, VAN) — a post is covered while an available
  unit is there or mobile to it. **Clear:** `TOC <unit>`.
- **Notify targets** (seconds to notify a crew): Purple 60, Red 120,
  Orange 180, Yellow 240, Green 300. These are training targets, not
  policy. MPDS (Medical Priority Dispatch System) colour priorities have
  been in use at OCACC since April 10, 2024, replacing the old Code 1–4
  language: Purple — emergent and immediate life-threatening; Red —
  emergent and potentially life-threatening; Orange — urgent and
  potentially serious, immediate threat to life unlikely; Yellow —
  non-urgent, not serious, immediate threat to life very unlikely;
  Green — same as Yellow, and may be deferred without being detrimental
  to patient outcome (Ontario MPDS definitions). No internal dispatch
  policy documents were found in the workspace — if Ibrahim has them,
  the targets can be corrected to match. For reference, the published
  response-time standards (crew notified to on scene, CTAS, 75% target)
  are: 1: 8 min, 2: 10, 3: 15, 4: 20, 5: 25, sudden cardiac arrest 6 min.
  Ontario dispatch response time is measured from call receipt until a
  dispatcher advises an ambulance service to send an ambulance; CACCs
  are expected to dispatch within 2 minutes of receiving an emergency call.
- **Score:** on-time vs late vs missed by priority, average notify time,
  average post coverage, level-zero seconds, grade S/A/B/C.

## Later

- **Randomized dispatcher events** (Alpha CAD, built 2026-12-11): the
  "Random incidents" button creates 6 incidents at random Ottawa places
  with random complaints and random priorities (Purple > Red > Orange >
  Yellow > Green, always at least one Purple and one Red); pending lists
  sort highest-first, map markers are coloured by priority, and
  reassigning a unit sends its old incident back to Pending.
- **Expand the simulated CAD:** more scenarios, timed calls, scoring per
  scenario, PPS audio once a file exists.
- Bring the finished tool to the training team for new dispatchers
  (the geo tool's original purpose), keeping it separate from the
  eventual full CAD project.
