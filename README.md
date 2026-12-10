# OCACC Training Tool — v1

A clean, static rebuild of the multi-pane dispatch trainer for Ottawa
Paramedic Services / Ottawa Communication Centre (OCACC) trainees, with a
**new CT (Call Taking) Training section** built on Ibrahim's verified
Ottawa geography.

**Training only.** Nothing in this tool connects to a live CAD, radio
system, or dispatch system. All incidents, units, and calls are training
data stored only in the browser for the session.

## What v1 includes

| Page | What it does |
|---|---|
| `index.html` | Home — 7 tiles: CT Training (new), Incident / Regional / Alpha Fundamentals, Incident / Regional / Alpha Scenarios |
| `ct-training.html` | **CT Training (new):** geography drill in all 4 modes from the old geo tool (Full Eval Practice, Study & Learn, Multiple Choice, Full Map Matching), a call-taking address drill, and a working CALLTAKER intake pane |
| `fundamentals/incident.html` | Inform CAD Basics: PowerLine trainer (ENR, NTF, DPT, ARR, STG, PTC, ARD, TOC, plus COM/COS/RE/CAN/OD/RSW/EMOV/OTF/FRT/ADDC), unit lifecycle, scoring, geography quiz, 10-2000 radio simulator |
| `fundamentals/regional.html` | SDG & Prescott-Russell: roads quiz, bases (sectors 1–4 + SDG), deployment planner |
| `fundamentals/alpha.html` | Ottawa wards: roads quiz, bases (6 sectors), deployment planner |
| `cad/incident.html` | Multi-pane simulated CAD — Ottawa |
| `cad/regional.html` | Multi-pane simulated CAD — SDG & Prescott-Russell |
| `cad/alpha.html` | Multi-pane simulated CAD — Ottawa wards |

Every simulated CAD page has 3 PowerLines, Units / Pending / Low Acuity
panes, Assigned / SCAD / CALLTAKER tabs, a Leaflet map, scenario buttons,
and a status bar.

## What is verified vs placeholder

**Verified (real data in this repo):**
- Geography — `data/geo-data.js`: **70 entries extracted programmatically
  from `OCACC-Geo-Training-Tool/index.html`** — 38 neighbourhoods,
  22 landmarks, 7 rural towns, 3 roadways — each with name, major
  intersection, lat/lng, and polygon (45) or polyline (3) where present.
  No locations were invented.
- Incident CAD — units 4110, 4127, 4145, 4243; incidents #540
  (164 Glamorgan Dr, 19004 Heart Problem) and #357 (2 Paul Metivier,
  13A01 Diabetic Problem); hospitals Montfort / Ottawa General / CHEO;
  the talkgroup list; PowerLine commands; the unit lifecycle
  AVA → NTF → ENR → STG → ARR → PTC → DPT → ARD → TOC → AVA.
  All observed on the colleague's live site.
- Regional / Alpha structure — Regional: 22 bases, sectors 1–4 + SDG.
  Alpha: 57 markers, 6 Ottawa sectors (West, West Central, North, South,
  East Central, East).

**Placeholder — clearly labelled in the app and in `data/sample-data.js`:**
- Regional and Alpha scenario incidents/units are structure-only samples
  built on real geo-data place names (e.g. Rockland, Casselman, Kanata).
  They are marked `SAMPLE — PLACEHOLDER` in the UI.
- The 22 Regional and 57 Alpha base coordinates were **not** in the
  shared files, so v1 shows verified geo-data towns/neighbourhoods as
  map markers instead of inventing base locations.
- The colleague's geography quiz had 125 locations — those files were
  not shared, so they are **not** in v1. Our quiz uses the verified 70.
- PPS audio: no audio file was shared; the player is a labelled placeholder.
- The "47 pending incidents" figure from the colleague's Basics page is
  noted as such; v1 shows the verified sample incidents, not 47 invented ones.

## Bugs from the colleague's version fixed in v1

1. **Shared dataset:** all three scenario CADs showed the same Ottawa
   units/incidents. Each v1 CAD now has its own dataset by construction.
2. **Alpha zoom:** Alpha maps loaded zoomed out to Kingston/Watertown.
   Every map is now fitted to its own region *and* to the markers drawn.
3. **Narrow viewport:** panes overlapped/clipped. The layout is a responsive
   grid that stacks to one column below 900px; tables scroll inside panes.
4. **Stages panel:** its close button did not work. Ours is a real button,
   also closes on Escape, and stays closed.
5. **Inconsistent counts:** footer "Units: 19" vs "165 Units" in the pane.
   The v1 status bar is computed from live state on every render.
6. **Duplicate Start Quiz buttons** and **empty CALLTAKER tab:** one start
   control per quiz; the CALLTAKER tab is a working intake form.
7. **10-2000 trigger:** the button is now explicitly a *simulated* alarm
   (training only, nothing transmitted).

## Stack

Plain HTML / CSS / JS — **no build step, no framework, no npm install.**
Leaflet 1.9.4 via CDN (same as the old geo tool). Shared code lives in
`assets/js/common.js`; page logic in `assets/js/ct-training.js`,
`fundamentals.js`, and `cad.js`. Code follows Ibrahim's rule: industry
standards, with comments explaining functions, variables, and decisions.

## Run locally

Just open `index.html` in a browser, or serve the folder (recommended,
so Leaflet tiles and relative paths behave normally):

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

## Test results (v1, local — 2026-12-10)

- `node --check` on all 6 JS files (`data/*.js`, `assets/js/*.js`): **all pass**.
- Served with `python3 -m http.server` and fetched every page and asset:
  **16/16 returned HTTP 200**, and every local `src`/`href` in every HTML
  file resolves to an existing file.
- jsdom harness: **58/58 checks passed**, with real Leaflet 1.9.4 loaded from
  the CDN (`typeof L === 'object'`, map element populated). Covered: geo data =
  70 entries (38/22/7/3), all 4 CT drill modes incl. Matching (6 letters),
  address drill, CALLTAKER intake (CT-1001), PowerLine NTF/ENR + bad-command
  scoring, Stages close/reopen, simulated-only 10-2000, ENP deployment,
  all 3 CADs with distinct datasets (incident 540/541, regional 601/603,
  alpha 701/703), status-bar counts matching the panes, scenario buttons,
  tabs, and PPS placeholder.
- Leaflet CDN + OSM tiles reachable (HTTP 200) at test time.
- **Not yet verified in a real browser** (no browser on this VM): visual
  map rendering, tile loading on the user's network, and the narrow-width
  stacked layout should get one live look before showing the training team.
  The CSS breakpoints are in place (`@media 1100px / 900px / 560px`).

## Next steps

1. **Expand the simulated CAD** (Ibrahim's later ask): more scenarios,
   timed calls, scoring per scenario, PPS audio once a file exists.
2. **Import the colleague's remaining files** when shared: the 125-location
   geography set, the 165-unit roster, the 22/57 base coordinates, and
   real Regional/Alpha incident sets — replace the `SAMPLE — PLACEHOLDER`
   datasets in `data/sample-data.js` and delete the placeholder labels.
3. Bring the finished tool to the training team for new dispatchers
   (the geo tool's original purpose), keeping it separate from the
   eventual full CAD project.
