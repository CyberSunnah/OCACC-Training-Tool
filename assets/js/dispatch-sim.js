// OCACC Training Tool — Dispatch Sim game
// A timed assignment-practice game: Start deals a random set of units
// at their bases (BSE), then drops calls at random intervals, random
// places and random priorities. The dispatcher assigns units with the
// PowerLine (NTF <unit> <call>). The crew then radios in: they book
// mobile (ENR) a few seconds after NTF and arrive on scene after a
// travel time — the dispatcher has to ARR them. After time on scene
// the crew is ready to clear: CAN <unit> cc (call canceled) or
// CAN <unit> cx (refused), or transport with DPT <unit> /civ,,,,2,2
// (hospital / CTAS) then ARD and TOC. The sim never names the next
// step — the dispatcher has to know the lifecycle. Score = how fast
// each priority was notified vs its target.
//
// Lifecycle (from the colleague tool's StatusDrill, reference only):
// AVA → NTF → ENR → (STG) → ARR → (PTC) → DPT → ARD → TOC → AVA.
// BSE = at base: the unit is at its base/post and still available for
// redirect — the colleague tool's UnitQueue groups BSE with AVA, NTF,
// ENR, STG, AP, ENP and LA as the statuses most available for redirect,
// vs ARR, PTC, DPT, ARD, TOC, NRP, ERP, ARP. STG and PTC are optional
// steps and are not commands in this sim.
//
// Targets (seconds to notify a crew): Purple 60, Red 120, Orange 180,
// Yellow 240, Green 300. These are training targets, not policy —
// MPDS (Medical Priority Dispatch System) replaced the old Code 1–4
// language at OCACC on April 10, 2024, with colour priorities:
// Purple emergent and immediate life-threatening, Red emergent and
// potentially life-threatening, Orange urgent and potentially serious,
// Yellow non-urgent, Green non-urgent and deferrable (Ontario MPDS
// definitions). Response-time standards (crew notified to on scene,
// CTAS): 1: 8 min, 2: 10, 3: 15, 4: 20, 5: 25, sudden cardiac arrest
// 6 min, 75% target.

(function () {
  'use strict';
  const { $, shuffle, createMap, logLine, esc, findUnit, attachCommandHistory } = window.OCACC;
  const S = window.OCACC_SAMPLE;
  const GEO = window.OCACC_GEO || [];

  // ---------- static game data ----------
  // Six Ottawa posts, one per sector. Post codes are OT + the first
  // three letters of the place (OTKAN, OTBAR, …). Codes are what ENP takes.
  const POSTS = [
    { code: 'OTKAN', name: 'Kanata', place: 'Kanata' },
    { code: 'OTBAR', name: 'Barrhaven', place: 'Barrhaven' },
    { code: 'OTORL', name: 'Orléans', place: 'Orléans' },
    { code: 'OTCEN', name: 'Centretown', place: 'Centretown' },
    { code: 'OTWST', name: 'Westboro', place: 'Westboro' },
    { code: 'OTVAN', name: 'Vanier', place: 'Vanier' }
  ];
  // Seconds to notify a crew, by priority (see header note).
  const TARGETS = { Purple: 60, Red: 120, Orange: 180, Yellow: 240, Green: 300 };
  const DIFFS = {
    easy: { label: 'Easy', units: [6, 8], calls: 8, gap: [45, 75], backToBack: 0 },
    medium: { label: 'Medium', units: [5, 6], calls: 10, gap: [25, 45], backToBack: 0.15 },
    hard: { label: 'Hard', units: [4, 5], calls: 12, gap: [10, 25], backToBack: 0.3 }
  };
  // Call lifecycle: each status follows the previous one. AVA and BSE
  // are the available states — a unit in either can be notified (NTF).
  const NEXT_STATUS = { NTF: 'ENR', ENR: 'ARR', ARR: 'DPT', DPT: 'ARD', ARD: 'TOC' };
  const AVAILABLE = ['AVA', 'BSE'];
  const BUSY = ['NTF', 'ENR', 'ARR', 'DPT', 'ARD'];
  // Hospitals for DPT: /civ, /gen, /mft, /cheo, /qch.
  const HOSPITALS = { CIV: 'Civic', GEN: 'General', MFT: 'Montfort', CHEO: "CHEO Children's", QCH: 'Queensway Carleton' };
  const DIFF_NOTES = {
    easy: 'Easy: 8 calls, 45–75s between calls.',
    medium: 'Medium: 10 calls, 25–45s between calls.',
    hard: 'Hard: 12 calls, 10–25s between calls, sometimes back to back.'
  };
  // Priority weights for random calls (Purple 10, Red 20, Orange 30, Yellow 25, Green 15).
  const PRI_POOL = ['Purple', 'Red', 'Red', 'Orange', 'Orange', 'Orange', 'Yellow', 'Yellow', 'Green', 'Purple'];
  const PRIORITY = {};
  (S.priorities || []).forEach((p) => { PRIORITY[p.name] = p; });
  function priorityOf(call) { return PRIORITY[call.priority] || PRIORITY.Green; }
  function byPriority(a, b) { return priorityOf(a).rank - priorityOf(b).rank; }
  function priChip(call) {
    const p = priorityOf(call);
    return `<span class="pri" style="background:${p.colour};color:${p.text}">${esc(p.name)}</span>`;
  }
  function randInt(min, max) { return min + Math.floor(Math.random() * (max - min + 1)); }
  function ottawaPlaces() {
    const b = S.mapViews.ottawa;
    return GEO.filter((e) =>
      (e.category === 'neighborhoods' || e.category === 'landmarks') &&
      e.lat >= b[0][0] && e.lat <= b[1][0] && e.lng >= b[0][1] && e.lng <= b[1][1]);
  }
  function placeLatLng(place) {
    const hit = GEO.find((e) => e.name === place);
    return hit ? [hit.lat, hit.lng] : [45.42, -75.69];
  }

  // ---------- game state ----------
  let difficulty = 'easy';
  let running = false;
  let clock = 0; // seconds since Start
  let timer = null;
  let units = [];
  let calls = [];
  let nextCallId = 801;
  let callsDropped = 0;
  let callsTotal = 0;
  let nextCallAt = 0;
  let extraCallAt = null; // back-to-back call (Medium/Hard)
  let map = null, unitMarkers = [], callMarkers = [], postMarkers = [];
  // Stats for the end-of-game summary.
  let stats = null;
  function freshStats() {
    return { notified: [], late: 0, onTime: 0, coverageSamples: [], levelZeroSec: 0, missed: 0, canceled: 0, refused: 0 };
  }

  // ---------- rendering ----------
  // Queues are real tables with a header row over each column, like
  // the colleague's CAD: Unit | Status | Location, and the same
  // columned style for Pending and Assigned incidents.
  function unitLocation(u) {
    // On a call: the incident's address. Otherwise: the unit's post.
    if (u.call) {
      const c = calls.find((x) => x.id === u.call);
      if (c) return c.address;
    }
    const post = POSTS.find((p) => p.code === u.post);
    return post ? post.name : u.post;
  }
  function renderAll() {
    $('sim-units').innerHTML = units.map((u, i) => {
      // Units on Purple/Red calls get the dark navy row, like the
      // colleague's RED rows; the rest alternate slate shades.
      const call = u.call ? calls.find((c) => c.id === u.call) : null;
      const cls = call && (call.priority === 'Purple' || call.priority === 'Red')
        ? 'urow-hot' : (i % 2 ? 'urow2' : 'urow');
      return `<tr class="${cls}"><td><strong>${esc(u.id)}</strong></td><td>${esc(u.status)}</td>` +
        `<td>${esc(unitLocation(u))}</td></tr>`;
    }).join('') || '<tr><td colspan="3">No units yet — press Start.</td></tr>';
    const pending = calls.filter((c) => c.status === 'Pending').sort(byPriority);
    const assigned = calls.filter((c) => c.status === 'Assigned');
    const done = calls.filter((c) => c.status === 'Done');
    // A crew on scene shows up so the dispatcher knows to ARR it.
    const onScene = (c) => c.status === 'Assigned' && c.unit &&
      (() => { const u = units.find((x) => x.id === c.unit); return u && u.onScene && u.status === 'ENR'; })();
    $('sim-pending').innerHTML = pending.map((c) => {
      const age = clock - c.createdAt;
      const target = TARGETS[c.priority];
      const late = age > target;
      return `<tr class="prow" data-call-id="${esc(c.id)}"><td><strong>#${esc(c.id)}</strong></td><td>${priChip(c)}</td>` +
        `<td>${esc(c.address)}<span class="cell-sub">${age}s${late ? ' — LATE' : ` / ${target}s`}</span></td>` +
        `<td>${esc(c.code)}</td></tr>`;
    }).join('') || '<tr><td colspan="4">No pending calls.</td></tr>';
    $('sim-assigned').innerHTML = assigned.map((c) => {
      // A crew on scene shows up here so the dispatcher knows to ARR it;
      // a crew ready to clear shows the CAN prompt here too, since the
      // Log may be closed.
      const unit = c.unit ? units.find((x) => x.id === c.unit) : null;
      const clearReady = unit && unit.clearPrompted && unit.status === 'ARR';
      const sub = onScene(c) ? '<span class="cell-sub">On scene — ARR needed</span>'
        : clearReady ? `<span class="cell-sub">Ready to clear — CAN ${esc(c.unit.replace(/\D/g, ''))} cc / cx</span>`
        : `<span class="cell-sub">notified in ${c.notifySec}s${c.late ? ' (late)' : ''}</span>`;
      return `<tr class="pri-${esc(c.priority)}" data-call-id="${esc(c.id)}"><td><strong>#${esc(c.id)}</strong></td><td>${esc(c.unit || '—')}</td>` +
        `<td>${esc(c.address)}${c.destination ? `<span class="cell-sub">→ ${esc(c.destination)}, CTAS ${c.ctas}</span>` : ''}</td>` +
        `<td>${esc(c.code)}${sub}</td></tr>`;
    }).join('') || '<tr><td colspan="4">No units on calls.</td></tr>';
    $('sim-done').innerHTML = done.map((c) =>
      `<tr class="done"><td><strong>#${esc(c.id)}</strong></td><td>${esc(c.unit || '—')}</td>` +
      `<td>${esc(c.outcome || c.status)}${c.destination ? ` → ${esc(c.destination)}, CTAS ${c.ctas}` : ''}</td></tr>`
    ).join('') || '<tr><td colspan="3">Nothing completed yet.</td></tr>';
    // Coverage: a post is covered if an available unit is there or mobile to it.
    const covered = POSTS.filter((p) => units.some((u) =>
      (AVAILABLE.includes(u.status) || u.status === 'MOBILE') && u.post === p.code)).length;
    const avail = units.filter((u) => AVAILABLE.includes(u.status)).length;
    $('sim-coverage').textContent = running
      ? `Coverage: ${covered}/${POSTS.length} posts · ${avail} unit${avail === 1 ? '' : 's'} available` +
        (avail === 0 ? ' · LEVEL ZERO — no units available' : '') +
        ` · Calls: ${callsDropped}/${callsTotal} dropped · Clock: ${clock}s`
      : 'No game running.';
    $('sim-posts').innerHTML = POSTS.map((p) => {
      const ok = units.some((u) => (AVAILABLE.includes(u.status) || u.status === 'MOBILE') && u.post === p.code);
      return `<li><strong>${esc(p.code)}</strong> — ${esc(p.name)} · ${ok ? 'Covered' : 'Uncovered'}</li>`;
    }).join('');
    $('sim-statusbar').textContent = running
      ? `Running · ${DIFFS[difficulty].label} · Clock ${clock}s · Calls ${callsDropped}/${callsTotal} · Available ${avail}/${units.length} · Coverage ${covered}/${POSTS.length} · Pending ${pending.length} · Active ${assigned.length}`
      : 'Ready — pick a difficulty and press Start.';
    // Assigner bar: pending calls are the notifications.
    $('sim-notif').textContent = running && pending.length
      ? `${pending.length} pending call${pending.length === 1 ? '' : 's'}`
      : 'No active notifications';
    renderMapMarkers();
  }

  function renderMapMarkers() {
    if (!map) return;
    [...unitMarkers, ...callMarkers, ...postMarkers].forEach((m) => map.removeLayer(m));
    unitMarkers = []; callMarkers = []; postMarkers = [];
    postMarkers = POSTS.map((p) => {
      const pos = placeLatLng(p.place);
      return L.marker(pos, {
        icon: L.divIcon({ className: '', html: `<div class="map-post">${esc(p.code)}</div>` })
      }).addTo(map).bindPopup(`<strong>Post ${esc(p.code)}</strong><br>${esc(p.name)}`);
    });
    unitMarkers = units.map((u, idx) => {
      const base = placeLatLng(POSTS.find((p) => p.code === u.post).place);
      const angle = idx * 2.399963; // golden angle spread, ~1 km
      const pos = [base[0] + Math.sin(angle) * 0.012, base[1] + Math.cos(angle) * 0.018];
      const dot = AVAILABLE.includes(u.status) ? '#2e9e5b' : u.status === 'MOBILE' ? '#e8a13a' : u.status === 'NTF' || u.status === 'ENR' ? '#e8a13a' : '#4a90d9';
      return L.marker(pos, {
        icon: L.divIcon({ className: '', html: `<div class="map-unit"><span class="dot" style="background:${dot}"></span>▲ ${esc(u.id)} · ${esc(u.status)}</div>` })
      }).addTo(map).bindPopup(`<strong>Unit ${esc(u.id)}</strong><br>Status: ${esc(u.status)}<br>Post: ${esc(u.post)}`);
    });
    callMarkers = calls.filter((c) => c.status === 'Pending').map((c) => {
      const p = priorityOf(c);
      const pos = placeLatLng(c.place);
      const m = L.marker(pos, {
        icon: L.divIcon({ className: '', html: `<div class="map-incident" style="background:${p.colour};color:${p.text}">#${esc(c.id)}</div>` })
      }).addTo(map).bindPopup(`<strong>#${esc(c.id)}</strong> · ${esc(p.name)}<br>${esc(c.address)}<br>${esc(c.code)}`);
      m._simCallId = c.id; // so the right-click Map action can open it
      return m;
    });
  }

  // ---------- calls ----------
  function dropCall() {
    const places = ottawaPlaces();
    const place = places[Math.floor(Math.random() * places.length)];
    const code = S.randomComplaints[Math.floor(Math.random() * S.randomComplaints.length)];
    const priority = PRI_POOL[Math.floor(Math.random() * PRI_POOL.length)];
    const call = {
      id: String(nextCallId++), address: `${place.intersection}, ${place.name}`,
      place: place.name, code, priority, createdAt: clock, status: 'Pending',
      unit: null, notifySec: null, late: false
    };
    calls.push(call);
    callsDropped++;
    logLine($('sim-log'), `Call #${call.id} (${priority}): ${call.address} — ${code}. Notify within ${TARGETS[priority]}s.`);
    // Back-to-back: sometimes another call lands a few seconds later.
    if (callsDropped < callsTotal && Math.random() < DIFFS[difficulty].backToBack) {
      extraCallAt = clock + randInt(3, 8);
    }
    scheduleNextCall();
    renderAll();
  }
  function scheduleNextCall() {
    const d = DIFFS[difficulty];
    nextCallAt = callsDropped < callsTotal ? clock + randInt(d.gap[0], d.gap[1]) : Infinity;
  }

  // ---------- game flow ----------
  function startGame() {
    const d = DIFFS[difficulty];
    const n = randInt(d.units[0], d.units[1]);
    // Random units: PTU/ATU mix, numbers 4101–4199, all starting at
    // their base in BSE status (at base, still available).
    const numbers = shuffle(Array.from({ length: 99 }, (_, i) => 4101 + i)).slice(0, n);
    units = numbers.map((num, idx) => {
      const post = POSTS[idx % POSTS.length];
      return {
        id: `${idx % 2 === 0 ? 'PTU' : 'ATU'}-${num}`, status: 'BSE',
        post: post.code, call: null, arriveAt: null,
        mobileAt: null, travelSec: null, arriveAtScene: null, onScene: false, clearAt: null, clearPrompted: false
      };
    });
    calls = []; nextCallId = 801; callsDropped = 0; callsTotal = d.calls;
    clock = 0; nextCallAt = 0; extraCallAt = null;
    stats = freshStats();
    running = true;
    $('sim-start').disabled = true;
    $('sim-stop').disabled = false;
    $('sim-summary').textContent = 'Game running — assign units as calls drop.';
    $('sim-log').textContent = '';
    logLine($('sim-log'), `${d.label} game started: ${units.length} units at bases (BSE), ${callsTotal} calls coming.`);
    dropCall(); // first call drops immediately
    timer = setInterval(tick, 1000);
    renderAll();
  }

  function tick() {
    if (!running) return;
    clock++;
    // Mobile units arrive at their post (back to base).
    // Crews radio in their own status changes: a notified crew books
    // mobile (ENR) a few seconds after NTF, then arrives on scene
    // after its travel time — the dispatcher has to ARR it from there.
    units.forEach((u) => {
      if (u.status === 'MOBILE' && u.arriveAt !== null && clock >= u.arriveAt) {
        u.status = 'BSE'; u.arriveAt = null;
        logLine($('sim-log'), `${u.id} arrived at post ${u.post} (BSE).`);
      }
      if (u.status === 'NTF' && u.mobileAt !== null && clock >= u.mobileAt) {
        u.mobileAt = null;
        u.status = 'ENR';
        u.arriveAtScene = clock + (u.travelSec || randInt(20, 45));
        logLine($('sim-log'), `Crew radios: ${u.id} mobile to #${u.call}.`);
      }
      if (u.status === 'ENR' && u.arriveAtScene !== null && clock >= u.arriveAtScene) {
        u.arriveAtScene = null;
        u.onScene = true;
        logLine($('sim-log'), `Crew on scene #${u.call} — ARR ${u.id}.`);
      }
      if (u.status === 'ARR' && u.clearAt !== null && clock >= u.clearAt && !u.clearPrompted) {
        u.clearPrompted = true;
        logLine($('sim-log'), `Crew ready to clear #${u.call} — CAN ${u.id.replace(/\D/g, '')} cc (call canceled) / cx (refused), or DPT to transport.`);
      }
    });
    // Coverage + level-zero sampling, once a second.
    const covered = POSTS.filter((p) => units.some((u) =>
      (AVAILABLE.includes(u.status) || u.status === 'MOBILE') && u.post === p.code)).length;
    stats.coverageSamples.push(covered / POSTS.length);
    if (units.filter((u) => AVAILABLE.includes(u.status)).length === 0) stats.levelZeroSec++;
    // Drop scheduled calls.
    if (extraCallAt !== null && clock >= extraCallAt && callsDropped < callsTotal) {
      extraCallAt = null;
      dropCall();
    } else if (callsDropped < callsTotal && clock >= nextCallAt) {
      dropCall();
    }
    renderAll();
    // Game ends when every call has dropped, none is pending, and no
    // unit is still working a call — the dispatcher drives each unit
    // through its lifecycle, so a forgotten unit holds the game open.
    if (callsDropped >= callsTotal &&
        !calls.some((c) => c.status === 'Pending') &&
        !units.some((u) => u.call !== null)) {
      endGame(false);
    }
  }

  function endGame(stopped) {
    running = false;
    clearInterval(timer);
    timer = null;
    $('sim-start').disabled = false;
    $('sim-stop').disabled = true;
    // Unassigned pending calls count as missed.
    calls.filter((c) => c.status === 'Pending').forEach((c) => {
      c.status = 'Done'; c.late = true; stats.missed++;
      logLine($('sim-log'), `#${c.id} (${c.priority}) never assigned — missed.`);
    });
    const notified = stats.notified;
    const avg = notified.length
      ? Math.round(notified.reduce((a, n) => a + n, 0) / notified.length) : 0;
    const cov = stats.coverageSamples.length
      ? Math.round(100 * stats.coverageSamples.reduce((a, n) => a + n, 0) / stats.coverageSamples.length) : 0;
    const onTimePct = notified.length ? Math.round(100 * stats.onTime / notified.length) : 0;
    const grade = onTimePct >= 90 && cov >= 80 ? 'S' : onTimePct >= 75 && cov >= 60 ? 'A' : onTimePct >= 50 ? 'B' : 'C';
    $('sim-summary').textContent =
      `${stopped ? 'Stopped' : 'Game over'} — Grade ${grade}. ` +
      `Calls: ${callsTotal} · Notified on time: ${stats.onTime}/${notified.length} (${onTimePct}%) · ` +
      `Late: ${stats.late} · Missed: ${stats.missed} · Canceled: ${stats.canceled} · Refused: ${stats.refused} · Avg notify: ${avg}s · ` +
      `Coverage: ${cov}% of posts covered on average · Level zero: ${stats.levelZeroSec}s.`;
    logLine($('sim-log'), `Game over — Grade ${grade}. On time ${stats.onTime}/${notified.length}, late ${stats.late}, missed ${stats.missed}, canceled ${stats.canceled}, refused ${stats.refused}, avg notify ${avg}s, coverage ${cov}%, level zero ${stats.levelZeroSec}s.`);
    renderAll();
  }

  // ---------- PowerLine ----------
  // Three PowerLines share one handler; `input` is whichever one the
  // command was typed in. Feedback goes to the shared line under them.
  function handlePowerline(input) {
    const feedback = $('sim-pl-feedback');
    const raw = input.value.trim();
    if (!raw) return;
    const parts = raw.split(/\s+/).filter(Boolean);
    const cmd = parts[0].toUpperCase();
    const unit = findUnit(units, parts[1] || '');
    let ok = true, msg = '';
    if (!running) {
      ok = false; msg = 'No game running — press Start first.';
    } else if (cmd === 'ENP') {
      // ENP <unit> <post> — move an available unit to a post for coverage.
      const post = POSTS.find((p) => p.code === (parts[2] || '').toUpperCase());
      if (!unit) { ok = false; msg = `Unit ${esc(parts[1] || '')} is not in this game.`; }
      else if (!post) { ok = false; msg = `Post ${esc(parts[2] || '')} not found. Posts: ${POSTS.map((p) => p.code).join(', ')}.`; }
      else if (!AVAILABLE.includes(unit.status)) { ok = false; msg = `${unit.id} is ${unit.status} — only available units can move posts.`; }
      else {
        unit.post = post.code; unit.status = 'MOBILE'; unit.arriveAt = clock + 20;
        msg = `${unit.id} mobile to post ${post.code} (${post.name}), arriving in ~20s.`;
      }
    } else if (cmd === 'NTF') {
      // NTF <unit> <call> — notify the crew. Records the notify time.
      // An AVA or BSE unit can be notified; a unit already on a call
      // is reassigned and its old call goes back to Pending.
      const call = calls.find((c) => c.id === (parts[2] || ''));
      if (!unit) { ok = false; msg = `Unit ${esc(parts[1] || '')} is not in this game.`; }
      else if (!call) { ok = false; msg = `Call #${esc(parts[2] || '')} is not in this game.`; }
      else if (call.status !== 'Pending') { ok = false; msg = `#${call.id} is already ${call.status}.`; }
      else if (!AVAILABLE.includes(unit.status)) { ok = false; msg = `${unit.id} is ${unit.status} — pick an available unit.`; }
      else {
        if (unit.call) {
          const prev = calls.find((c) => c.id === unit.call);
          if (prev) prev.status = 'Pending';
        }
        const notifySec = clock - call.createdAt;
        const target = TARGETS[call.priority];
        call.status = 'Assigned'; call.unit = unit.id; call.notifySec = notifySec;
        call.late = notifySec > target;
        unit.status = 'NTF'; unit.call = call.id;
        // Crew radios: they book mobile (ENR) a few seconds after NTF,
        // then arrive on scene after their travel time.
        unit.mobileAt = clock + randInt(3, 8);
        unit.travelSec = randInt(20, 45);
        unit.arriveAtScene = null; unit.onScene = false; unit.clearAt = null; unit.clearPrompted = false;
        stats.notified.push(notifySec);
        if (call.late) stats.late++; else stats.onTime++;
        msg = `${unit.id} notified for #${call.id} (${call.priority}) in ${notifySec}s` +
          (call.late ? ` — LATE (target ${target}s)` : ` — on target (${target}s)`);
      }
    } else if (['ENR', 'ARR', 'DPT', 'ARD'].includes(cmd)) {
      // Lifecycle steps, in order: NTF → ENR → ARR → DPT → ARD → TOC.
      // The sim never names the next step — the dispatcher has to know
      // the order. A wrong step is an error, without saying what follows.
      if (!unit) { ok = false; msg = `Unit ${esc(parts[1] || '')} is not in this game.`; }
      else if (!unit.call) { ok = false; msg = `${unit.id} is not on a call — NTF it on a call first.`; }
      else if (NEXT_STATUS[unit.status] !== cmd) {
        ok = false;
        msg = `${unit.id} is ${unit.status} — ${cmd} doesn't follow.`;
      } else if (cmd === 'DPT') {
        // DPT <unit> /<hospital>,,,,<ctas>,<n> — depart to a hospital
        // on a CTAS, e.g. DPT 4115 /civ,,,,2,2 (Civic, CTAS 2). The
        // hospital codes are CIV, GEN, MFT, CHEO, QCH. The number
        // after the CTAS is passed through as given.
        const arg = parts[2] || '';
        const dest = arg.replace(/^\//, '').split(',')[0].toUpperCase();
        const nums = arg.split(',').slice(1).map((x) => x.trim()).filter((x) => x !== '');
        const ctas = parseInt(nums[0], 10);
        if (!HOSPITALS[dest]) { ok = false; msg = `DPT needs a hospital: /civ, /gen, /mft, /cheo or /qch. E.g. DPT ${unit.id.replace(/\D/g, '')} /civ,,,,2,2.`; }
        else if (![1, 2, 3, 4, 5].includes(ctas)) { ok = false; msg = `DPT needs a CTAS 1–5, e.g. DPT ${unit.id.replace(/\D/g, '')} /civ,,,,2,2.`; }
        else {
          const call = calls.find((c) => c.id === unit.call);
          if (call) { call.destination = HOSPITALS[dest]; call.ctas = ctas; }
          unit.status = 'DPT';
          msg = `${unit.id}: DPT on #${unit.call} → ${HOSPITALS[dest]}, CTAS ${ctas}.`;
        }
      } else {
        if (cmd === 'ENR') {
          // Dispatcher books mobile before the crew radios it: same
          // travel time, crew arrival still follows.
          unit.mobileAt = null;
          unit.arriveAtScene = clock + (unit.travelSec || randInt(20, 45));
        }
        if (cmd === 'ARR') {
          unit.onScene = false;
          unit.clearAt = clock + randInt(30, 60);
          unit.clearPrompted = false;
        }
        unit.status = cmd;
        msg = `${unit.id}: ${cmd} on #${unit.call}.`;
      }
    } else if (cmd === 'TOC') {
      // TOC <unit> — transport complete: the call is Done, the unit
      // is available again at its post. Follows ARD.
      if (!unit) { ok = false; msg = `Unit ${esc(parts[1] || '')} is not in this game.`; }
      else if (!unit.call) { ok = false; msg = `${unit.id} is not on a call.`; }
      else if (unit.status !== 'ARD') { ok = false; msg = `${unit.id} is ${unit.status} — TOC follows ARD. Use AVA to free it now instead.`; }
      else {
        const call = calls.find((c) => c.id === unit.call);
        if (call) { call.status = 'Done'; call.outcome = 'Transported'; }
        msg = `${unit.id}: transport complete on #${unit.call}, available at post ${unit.post}.`;
        unit.call = null; unit.status = 'AVA';
        unit.mobileAt = null; unit.arriveAtScene = null; unit.onScene = false; unit.clearAt = null; unit.clearPrompted = false;
      }
    } else if (cmd === 'CAN') {
      // CAN <unit> cc|cx — clear the call without transporting:
      // cc = call canceled, cx = refused (cx meaning is the
      // dispatcher's recollection, unconfirmed).
      const code = (parts[2] || '').toLowerCase();
      if (!unit) { ok = false; msg = `Unit ${esc(parts[1] || '')} is not in this game.`; }
      else if (!unit.call) { ok = false; msg = `${unit.id} is not on a call.`; }
      else if (code !== 'cc' && code !== 'cx') { ok = false; msg = `CAN needs cc (call canceled) or cx (refused), e.g. CAN ${unit.id.replace(/\D/g, '')} cc.`; }
      else {
        const call = calls.find((c) => c.id === unit.call);
        const outcome = code === 'cc' ? 'Canceled' : 'Refused';
        if (call) { call.status = 'Done'; call.outcome = outcome; }
        if (code === 'cc') stats.canceled++; else stats.refused++;
        msg = `${unit.id}: #${unit.call} ${outcome.toLowerCase()} — available at post ${unit.post}.`;
        unit.call = null; unit.status = 'AVA';
        unit.mobileAt = null; unit.arriveAtScene = null; unit.onScene = false; unit.clearAt = null; unit.clearPrompted = false;
      }
    } else if (cmd === 'AVA') {
      // AVA <unit> — make the unit available now. If it was on a call,
      // the call goes back to Pending (it was not finished).
      if (!unit) { ok = false; msg = `Unit ${esc(parts[1] || '')} is not in this game.`; }
      else {
        const prev = unit.call ? calls.find((c) => c.id === unit.call) : null;
        if (prev && prev.status === 'Assigned') prev.status = 'Pending';
        msg = prev
          ? `${unit.id}: available at post ${unit.post} — #${prev.id} back to Pending.`
          : `${unit.id}: available at post ${unit.post}.`;
        unit.call = null; unit.status = 'AVA';
        unit.mobileAt = null; unit.arriveAtScene = null; unit.onScene = false; unit.clearAt = null; unit.clearPrompted = false;
      }
    } else if (cmd === 'BSE') {
      // BSE <unit> — put the unit at base. It stays available for
      // redirect and still counts for coverage at its post.
      if (!unit) { ok = false; msg = `Unit ${esc(parts[1] || '')} is not in this game.`; }
      else if (unit.call) { ok = false; msg = `${unit.id} is on #${unit.call} — finish or clear it first.`; }
      else if (!AVAILABLE.includes(unit.status) && unit.status !== 'MOBILE') { ok = false; msg = `${unit.id} is ${unit.status} — BSE is for available units.`; }
      else {
        unit.status = 'BSE'; unit.arriveAt = null;
        msg = `${unit.id}: at base (${unit.post}), still available.`;
      }
    } else {
      ok = false; msg = `Unknown command “${esc(cmd)}”. Use NTF <unit> <call>, ENR / ARR / DPT / ARD / TOC / AVA / BSE <unit>, ENP <unit> <post>.`;
    }
    if (ok) logLine($('sim-log'), `${raw} — ${msg.replace(/<[^>]+>/g, '')}`);
    feedback.textContent = msg;
    feedback.className = ok ? 'good' : 'bad';
    input.value = '';
    input.focus();
    renderAll();
  }

  // ---------- draggable, resizable, minimizable Log panel ----------
  // The Log floats over the map: it moves by its header and resizes
  // from its bottom-right corner. Each header also has a minimize
  // toggle (–/+) that collapses the panel to just its bar. Position,
  // size, collapsed and open state are saved in localStorage.
  // (v3 key: v2 positions were relative to the old map area, which
  // sat below the queues; the map is a right-hand column now.)
  const PANEL_KEY = 'ocacc-sim-panels-v3';
  function loadPanelState() {
    try { return JSON.parse(localStorage.getItem(PANEL_KEY)) || {}; } catch (e) { return {}; }
  }
  function savePanelState(panel) {
    try {
      const saved = loadPanelState();
      saved[panel.dataset.panel] = {
        left: panel.style.left, top: panel.style.top,
        width: panel.style.width, height: panel.style.height,
        minimized: panel.classList.contains('minimized'),
        open: !panel.classList.contains('hidden'),
      };
      localStorage.setItem(PANEL_KEY, JSON.stringify(saved));
    } catch (e) { /* ignore */ }
  }
  function restorePanelState() {
    const saved = loadPanelState();
    document.querySelectorAll('.hud-panel').forEach((p) => {
      const s = saved[p.dataset.panel];
      if (!s) return;
      if (s.left) p.style.left = s.left;
      if (s.top) p.style.top = s.top;
      if (s.width) p.style.width = s.width;
      if (s.height) p.style.height = s.height;
      if (s.left || s.top) { p.style.right = 'auto'; p.style.bottom = 'auto'; p.style.transform = 'none'; }
      if (s.minimized) {
        p.classList.add('minimized');
        const btn = p.querySelector('.hud-min');
        if (btn) btn.textContent = '+';
      }
      // The Log starts closed; only reopen it when it was saved open.
      if (s.open) p.classList.remove('hidden');
    });
  }
  function initDraggables() {
    restorePanelState();
    document.querySelectorAll('.hud-panel').forEach((panel) => {
      const head = panel.querySelector('.hud-head');
      if (!head) return;
      // Minimize toggle on the header button.
      const minBtn = panel.querySelector('.hud-min');
      if (minBtn) {
        minBtn.addEventListener('click', () => {
          const now = panel.classList.toggle('minimized');
          minBtn.textContent = now ? '+' : '–';
          savePanelState(panel);
        });
      }
      // Resize grip in the bottom-right corner.
      const grip = document.createElement('div');
      grip.className = 'hud-resize';
      grip.title = 'Drag to resize';
      panel.appendChild(grip);
      grip.addEventListener('pointerdown', (e) => {
        if (window.innerWidth < 900) return; // stacked layout: no resizing
        const container = document.querySelector('.sim-map-wrap');
        const crect = container.getBoundingClientRect();
        const prect = panel.getBoundingClientRect();
        const startW = parseInt(panel.style.width, 10) || panel.offsetWidth || prect.width;
        const startH = parseInt(panel.style.height, 10) || panel.offsetHeight || prect.height;
        const startX = e.clientX, startY = e.clientY;
        const left = prect.left - crect.left, top = prect.top - crect.top;
        e.preventDefault(); e.stopPropagation();
        const move = (ev) => {
          const w = Math.max(200, Math.min(startW + (ev.clientX - startX), crect.width - left - 4));
          const h = Math.max(140, Math.min(startH + (ev.clientY - startY), crect.height - top - 4));
          panel.style.width = w + 'px'; panel.style.height = h + 'px';
        };
        const up = () => {
          document.removeEventListener('pointermove', move);
          document.removeEventListener('pointerup', up);
          savePanelState(panel);
        };
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', up);
      });
      head.addEventListener('pointerdown', (e) => {
        if (window.innerWidth < 900) return; // stacked layout: no dragging
        if (e.target.closest('.hud-min') || e.target.closest('.hud-resize')) return;
        const container = document.querySelector('.sim-map-wrap');
        const crect = container.getBoundingClientRect();
        const prect = panel.getBoundingClientRect();
        // Pin right/bottom-anchored panels to left/top once, so the
        // drag math stays stable (also clears the PowerLine's centring).
        panel.style.left = (prect.left - crect.left) + 'px';
        panel.style.top = (prect.top - crect.top) + 'px';
        panel.style.right = 'auto'; panel.style.bottom = 'auto'; panel.style.transform = 'none';
        const dx = e.clientX - prect.left, dy = e.clientY - prect.top;
        panel.classList.add('dragging');
        const move = (ev) => {
          // Keep the whole panel on screen — it can never be dragged
          // somewhere it can't be reached again.
          let x = ev.clientX - crect.left - dx, y = ev.clientY - crect.top - dy;
          x = Math.max(0, Math.min(x, crect.width - prect.width));
          y = Math.max(0, Math.min(y, crect.height - 40));
          panel.style.left = x + 'px'; panel.style.top = y + 'px';
        };
        const up = () => {
          panel.classList.remove('dragging');
          document.removeEventListener('pointermove', move);
          document.removeEventListener('pointerup', up);
          savePanelState(panel);
        };
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', up);
        e.preventDefault();
      });
    });
  }

  // ---------- wiring ----------
  // Three PowerLines, each with its own command history.
  const PL_INPUTS = ['sim-pl1-input', 'sim-pl2-input', 'sim-pl3-input'];
  function initSim() {
    PL_INPUTS.forEach((id, i) => attachCommandHistory($(id), `ocacc-sim-pl${i + 1}-history`));
    initDraggables();
    // Log open/close: the toggle in the top bar, and the × in the
    // Log's own header. Open state is remembered with the panel.
    const logPanel = document.querySelector('[data-panel="log"]');
    const logToggle = $('sim-log-toggle');
    const setLogOpen = (open) => {
      logPanel.classList.toggle('hidden', !open);
      logToggle.setAttribute('aria-pressed', open ? 'true' : 'false');
      savePanelState(logPanel);
    };
    // Restore left the Log closed unless it was saved open.
    logToggle.setAttribute('aria-pressed', logPanel.classList.contains('hidden') ? 'false' : 'true');
    logToggle.onclick = () => setLogOpen(logPanel.classList.contains('hidden'));
    const logClose = logPanel.querySelector('.hud-close');
    if (logClose) logClose.onclick = () => setLogOpen(false);
    // Reset layout: forget the Log panel's saved position, size,
    // collapsed and open state, and put it back to its default spot.
    $('sim-layout-reset').onclick = () => {
      try { localStorage.removeItem(PANEL_KEY); } catch (e) { /* ignore */ }
      document.querySelectorAll('.hud-panel').forEach((p) => {
        p.style.left = ''; p.style.top = ''; p.style.right = ''; p.style.bottom = '';
        p.style.transform = ''; p.style.width = ''; p.style.height = '';
        p.classList.remove('minimized');
        const btn = p.querySelector('.hud-min');
        if (btn) btn.textContent = '–';
      });
      setLogOpen(false);
    };
    document.querySelectorAll('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (running) return;
        difficulty = btn.dataset.diff;
        document.querySelectorAll('[data-diff]').forEach((b) =>
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
        $('sim-diff-note').textContent = DIFF_NOTES[difficulty];
      });
    });
    $('sim-start').onclick = startGame;
    $('sim-stop').onclick = () => { if (running) endGame(true); };
    $('sim-reset').onclick = () => {
      if (running) endGame(true);
      units = []; calls = []; clock = 0; callsDropped = 0;
      $('sim-log').textContent = '';
      $('sim-pl-feedback').textContent = '';
      $('sim-summary').textContent = 'Start a game to see your score.';
      logLine($('sim-log'), 'Sim reset.');
      renderAll();
    };
    // Tabs above the Incidents pane: Assigned Incidents / Completed.
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-tab]').forEach((b) => {
          const on = b === btn;
          b.classList.toggle('on', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        $('sim-assigned-wrap').classList.toggle('hidden', btn.dataset.tab !== 'assigned');
        $('sim-done-wrap').classList.toggle('hidden', btn.dataset.tab !== 'completed');
      });
    });
    PL_INPUTS.forEach((id) => {
      $(id.replace('-input', '-form')).addEventListener('submit', (e) => {
        e.preventDefault();
        handlePowerline($(id));
      });
    });
    // F12 focuses PL1, then cycles PL1 → PL2 → PL3 → PL1.
    let plFocus = 0;
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'F12') return;
      e.preventDefault();
      $(PL_INPUTS[plFocus]).focus();
      plFocus = (plFocus + 1) % PL_INPUTS.length;
    });
    initCallContextMenu();
    map = createMap('sim-map', S.mapViews.ottawa);
    renderAll();
    logLine($('sim-log'), 'Dispatch Sim ready. Pick a difficulty and press Start.');
  }

  // ---------- right-click a call → Map ----------
  // Right-click a row in Pending or Assigned for a small menu with one
  // action: Map — centres the map on that call and zooms in on it.
  function initCallContextMenu() {
    const menu = document.createElement('div');
    menu.className = 'ctx-menu';
    menu.id = 'sim-ctx-menu';
    menu.innerHTML = '<button type="button" data-ctx="map">Map — zoom to call</button>';
    document.body.appendChild(menu);
    let ctxCallId = null;
    const hideMenu = () => { menu.classList.remove('open'); ctxCallId = null; };
    ['sim-pending', 'sim-assigned'].forEach((id) => {
      $(id).addEventListener('contextmenu', (e) => {
        const row = e.target.closest('tr[data-call-id]');
        if (!row) return;
        e.preventDefault();
        ctxCallId = row.dataset.callId;
        // Keep the menu on screen.
        menu.style.left = Math.min(e.clientX, window.innerWidth - 190) + 'px';
        menu.style.top = Math.min(e.clientY, window.innerHeight - 70) + 'px';
        menu.classList.add('open');
      });
    });
    menu.addEventListener('click', (e) => {
      if (e.target.dataset.ctx !== 'map' || !ctxCallId) return;
      const id = ctxCallId;
      const call = calls.find((c) => c.id === id);
      hideMenu();
      if (!call || !map) return;
      const pos = placeLatLng(call.place);
      map.setView(pos, Math.max(map.getZoom(), 16));
      // Ring the spot briefly, and open the call's popup when its
      // pending marker is still on the map.
      if (typeof L !== 'undefined') {
        const ring = L.circleMarker(pos, { radius: 18, color: '#b3261e', weight: 2, fill: false }).addTo(map);
        setTimeout(() => { try { map.removeLayer(ring); } catch (err) { /* ignore */ } }, 3000);
      }
      const marker = callMarkers.find((m) => m._simCallId === id);
      if (marker) marker.openPopup();
    });
    document.addEventListener('click', (e) => { if (!menu.contains(e.target)) hideMenu(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideMenu(); });
  }

  // Test/debug handle: drives the game from jsdom tests without waiting
  // on real timers (dropCall / tick are the same functions the UI uses).
  window.dispatchSim = {
    get state() { return { running, difficulty, clock, units, calls, callsDropped, callsTotal, stats }; },
    get map() { return map; },
    start: startGame, dropCall, tick, endGame
  };

  document.addEventListener('DOMContentLoaded', initSim);
})();
