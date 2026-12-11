// OCACC Training Tool — Dispatch Sim game
// A timed assignment-practice game: Start deals a random set of units
// (some at posts, some mobile to a post), then drops calls at random
// intervals, random places and random priorities. The dispatcher assigns
// units with the PowerLine (NTF <unit> <call>), moves spare units to
// posts to keep coverage (ENP <unit> <post>), and clears units with
// TOC <unit>. Score = how fast each priority was notified vs its target.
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
  const { $, shuffle, createMap, logLine, esc, findUnit } = window.OCACC;
  const S = window.OCACC_SAMPLE;
  const GEO = window.OCACC_GEO || [];

  // ---------- static game data ----------
  // Six Ottawa posts, one per sector. Post codes are what ENP takes.
  const POSTS = [
    { code: 'KAN', name: 'Kanata', place: 'Kanata' },
    { code: 'BAR', name: 'Barrhaven', place: 'Barrhaven' },
    { code: 'ORL', name: 'Orléans', place: 'Orléans' },
    { code: 'CEN', name: 'Centretown', place: 'Centretown' },
    { code: 'WST', name: 'Westboro', place: 'Westboro' },
    { code: 'VAN', name: 'Vanier', place: 'Vanier' }
  ];
  // Seconds to notify a crew, by priority (see header note).
  const TARGETS = { Purple: 60, Red: 120, Orange: 180, Yellow: 240, Green: 300 };
  const DIFFS = {
    easy: { label: 'Easy', units: [6, 8], calls: 8, gap: [45, 75], busy: 60, backToBack: 0 },
    medium: { label: 'Medium', units: [5, 6], calls: 10, gap: [25, 45], busy: 75, backToBack: 0.15 },
    hard: { label: 'Hard', units: [4, 5], calls: 12, gap: [10, 25], busy: 90, backToBack: 0.3 }
  };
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
    return { notified: [], late: 0, onTime: 0, coverageSamples: [], levelZeroSec: 0, missed: 0 };
  }

  // ---------- rendering ----------
  function renderAll() {
    $('sim-units').innerHTML = units.map((u) =>
      `<tr><td><strong>${esc(u.id)}</strong></td><td>${esc(u.status)}</td>` +
      `<td>${esc(u.call ? `#${u.call}` : '—')}</td><td>${esc(u.post)}</td></tr>`).join('') || '<tr><td colspan="4">No units yet — press Start.</td></tr>';
    const pending = calls.filter((c) => c.status === 'Pending').sort(byPriority);
    const assigned = calls.filter((c) => c.status === 'Assigned');
    const done = calls.filter((c) => c.status === 'Done');
    const callLine = (c) => {
      const age = clock - c.createdAt;
      const target = TARGETS[c.priority];
      const late = c.status === 'Pending' && age > target;
      return `<li>${priChip(c)} <strong>#${esc(c.id)}</strong> — ${esc(c.address)} · ${esc(c.code)} · ` +
        `${c.status === 'Pending' ? `${age}s${late ? ' — LATE' : ` / ${target}s`}` : `${esc(c.status)} · notified in ${c.notifySec}s${c.late ? ' (late)' : ''}`}</li>`;
    };
    $('sim-calls').innerHTML =
      pending.map(callLine).join('') + assigned.map(callLine).join('') + done.map(callLine).join('') ||
      '<li>No calls yet.</li>';
    // Coverage: a post is covered if an available unit is there or mobile to it.
    const covered = POSTS.filter((p) => units.some((u) =>
      (u.status === 'AVA' || u.status === 'MOBILE') && u.post === p.code)).length;
    const avail = units.filter((u) => u.status === 'AVA').length;
    $('sim-coverage').textContent = running
      ? `Coverage: ${covered}/${POSTS.length} posts · ${avail} unit${avail === 1 ? '' : 's'} available` +
        (avail === 0 ? ' · LEVEL ZERO — no units available' : '') +
        ` · Calls: ${callsDropped}/${callsTotal} dropped · Clock: ${clock}s`
      : 'No game running.';
    $('sim-posts').innerHTML = POSTS.map((p) => {
      const ok = units.some((u) => (u.status === 'AVA' || u.status === 'MOBILE') && u.post === p.code);
      return `<li><strong>${esc(p.code)}</strong> — ${esc(p.name)} · ${ok ? 'Covered' : 'Uncovered'}</li>`;
    }).join('');
    $('sim-status').textContent = running
      ? `Running · ${DIFFS[difficulty].label} · Clock ${clock}s · Calls ${callsDropped}/${callsTotal} · Available ${avail}/${units.length} · Coverage ${covered}/${POSTS.length}`
      : 'Ready — pick a difficulty and press Start.';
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
      const dot = u.status === 'AVA' ? '#2e9e5b' : u.status === 'MOBILE' ? '#e8a13a' : '#4a90d9';
      return L.marker(pos, {
        icon: L.divIcon({ className: '', html: `<div class="map-unit"><span class="dot" style="background:${dot}"></span>▲ ${esc(u.id)} · ${esc(u.status)}</div>` })
      }).addTo(map).bindPopup(`<strong>Unit ${esc(u.id)}</strong><br>Status: ${esc(u.status)}<br>Post: ${esc(u.post)}`);
    });
    callMarkers = calls.filter((c) => c.status === 'Pending').map((c) => {
      const p = priorityOf(c);
      const pos = placeLatLng(c.place);
      return L.marker(pos, {
        icon: L.divIcon({ className: '', html: `<div class="map-incident" style="background:${p.colour};color:${p.text}">#${esc(c.id)}</div>` })
      }).addTo(map).bindPopup(`<strong>#${esc(c.id)}</strong> · ${esc(p.name)}<br>${esc(c.address)}<br>${esc(c.code)}`);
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
    // Random units: PTU/ATU mix, numbers 4101–4199, most at a post,
    // the rest mobile to a post (they arrive ~20s in).
    const numbers = shuffle(Array.from({ length: 99 }, (_, i) => 4101 + i)).slice(0, n);
    units = numbers.map((num, idx) => {
      const post = POSTS[idx % POSTS.length];
      const mobile = Math.random() < 0.3;
      return {
        id: `${idx % 2 === 0 ? 'PTU' : 'ATU'}-${num}`, status: mobile ? 'MOBILE' : 'AVA',
        post: post.code, call: null, arriveAt: mobile ? randInt(15, 30) : null, busyUntil: null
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
    logLine($('sim-log'), `${d.label} game started: ${units.length} units, ${callsTotal} calls coming.`);
    dropCall(); // first call drops immediately
    timer = setInterval(tick, 1000);
    renderAll();
  }

  function tick() {
    if (!running) return;
    clock++;
    // Mobile units arrive at their post.
    units.forEach((u) => {
      if (u.status === 'MOBILE' && u.arriveAt !== null && clock >= u.arriveAt) {
        u.status = 'AVA'; u.arriveAt = null;
        logLine($('sim-log'), `${u.id} arrived at post ${u.post}.`);
      }
      // Busy units finish the call and return to their post.
      if (u.busyUntil !== null && clock >= u.busyUntil) {
        const call = calls.find((c) => c.id === u.call);
        if (call) call.status = 'Done';
        logLine($('sim-log'), `${u.id} cleared from #${u.call}, back at post ${u.post}.`);
        u.call = null; u.busyUntil = null; u.status = 'AVA';
      }
    });
    // Coverage + level-zero sampling, once a second.
    const covered = POSTS.filter((p) => units.some((u) =>
      (u.status === 'AVA' || u.status === 'MOBILE') && u.post === p.code)).length;
    stats.coverageSamples.push(covered / POSTS.length);
    if (units.filter((u) => u.status === 'AVA').length === 0) stats.levelZeroSec++;
    // Drop scheduled calls.
    if (extraCallAt !== null && clock >= extraCallAt && callsDropped < callsTotal) {
      extraCallAt = null;
      dropCall();
    } else if (callsDropped < callsTotal && clock >= nextCallAt) {
      dropCall();
    }
    renderAll();
    // Game ends when every call has dropped, none is pending, and no
    // unit is still busy on a call.
    if (callsDropped >= callsTotal &&
        !calls.some((c) => c.status === 'Pending') &&
        !units.some((u) => u.busyUntil !== null)) {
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
      `Late: ${stats.late} · Missed: ${stats.missed} · Avg notify: ${avg}s · ` +
      `Coverage: ${cov}% of posts covered on average · Level zero: ${stats.levelZeroSec}s.`;
    logLine($('sim-log'), `Game over — Grade ${grade}. On time ${stats.onTime}/${notified.length}, late ${stats.late}, missed ${stats.missed}, avg notify ${avg}s, coverage ${cov}%, level zero ${stats.levelZeroSec}s.`);
    renderAll();
  }

  // ---------- PowerLine ----------
  function handlePowerline() {
    const input = $('sim-pl-input');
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
      else if (unit.status !== 'AVA') { ok = false; msg = `${unit.id} is ${unit.status} — only available units can move posts.`; }
      else {
        unit.post = post.code; unit.status = 'MOBILE'; unit.arriveAt = clock + 20;
        msg = `${unit.id} mobile to post ${post.code} (${post.name}), arriving in ~20s.`;
      }
    } else if (['NTF', 'ENR', 'ARR', 'DPT'].includes(cmd)) {
      // NTF <unit> <call> — notify the crew. Records the notify time.
      const call = calls.find((c) => c.id === (parts[2] || ''));
      if (!unit) { ok = false; msg = `Unit ${esc(parts[1] || '')} is not in this game.`; }
      else if (!call) { ok = false; msg = `Call #${esc(parts[2] || '')} is not in this game.`; }
      else if (call.status !== 'Pending') { ok = false; msg = `#${call.id} is already ${call.status}.`; }
      else if (unit.status !== 'AVA') { ok = false; msg = `${unit.id} is ${unit.status} — pick an available unit.`; }
      else {
        // Reassignment: if the unit was on another call, that call
        // goes back to Pending (same rule as the Alpha CAD).
        if (unit.call) {
          const prev = calls.find((c) => c.id === unit.call);
          if (prev) prev.status = 'Pending';
        }
        const notifySec = clock - call.createdAt;
        const target = TARGETS[call.priority];
        call.status = 'Assigned'; call.unit = unit.id; call.notifySec = notifySec;
        call.late = notifySec > target;
        unit.status = 'NTF'; unit.call = call.id;
        unit.busyUntil = clock + DIFFS[difficulty].busy;
        stats.notified.push(notifySec);
        if (call.late) stats.late++; else stats.onTime++;
        msg = `${unit.id} notified for #${call.id} (${call.priority}) in ${notifySec}s` +
          (call.late ? ` — LATE (target ${target}s)` : ` — on target (${target}s)`);
      }
    } else if (cmd === 'TOC') {
      if (!unit) { ok = false; msg = `Unit ${esc(parts[1] || '')} is not in this game.`; }
      else {
        const prev = unit.call ? calls.find((c) => c.id === unit.call) : null;
        if (prev && prev.status === 'Assigned') prev.status = 'Pending';
        unit.call = null; unit.busyUntil = null; unit.status = 'AVA';
        msg = `${unit.id}: cleared, available at post ${unit.post}.`;
      }
    } else {
      ok = false; msg = `Unknown command “${esc(cmd)}”. Use NTF <unit> <call>, ENP <unit> <post>, TOC <unit>.`;
    }
    if (ok) logLine($('sim-log'), `${raw} — ${msg.replace(/<[^>]+>/g, '')}`);
    feedback.textContent = msg;
    feedback.className = ok ? 'good' : 'bad';
    input.value = '';
    input.focus();
    renderAll();
  }

  // ---------- wiring ----------
  function initSim() {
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
    $('sim-pl-form').addEventListener('submit', (e) => { e.preventDefault(); handlePowerline(); });
    // F12 focuses the PowerLine.
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'F12') return;
      e.preventDefault();
      $('sim-pl-input').focus();
    });
    map = createMap('sim-map', S.mapViews.ottawa);
    renderAll();
    logLine($('sim-log'), 'Dispatch Sim ready. Pick a difficulty and press Start.');
  }

  // Test/debug handle: drives the game from jsdom tests without waiting
  // on real timers (dropCall / tick are the same functions the UI uses).
  window.dispatchSim = {
    get state() { return { running, difficulty, clock, units, calls, callsDropped, callsTotal, stats }; },
    start: startGame, dropCall, tick, endGame
  };

  document.addEventListener('DOMContentLoaded', initSim);
})();
