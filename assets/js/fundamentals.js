// OCACC Training Tool — Fundamentals pages logic (v1)
// One file serves all three fundamentals pages; each page sets
// <body data-page="incident|regional|alpha"> and only its own section runs.
// Incident: Basics CAD trainer (PowerLine + lifecycle), geography mini-quiz,
//   and a 10-2000 radio simulator (training only — no real alarm is sent).
// Regional / Alpha: roads quiz + bases / deployment planners. Base
// coordinates were not shared, so markers come from verified geo-data
// (rural towns for Regional, neighbourhoods for Alpha) and the 22 / 57
// base counts are labelled TO-BE-IMPORTED.

(function () {
  'use strict';
  const { $, shuffle, sample, distanceKm, normalize, createMap, logLine, esc } = window.OCACC;
  const GEO = window.OCACC_GEO || [];
  const S = window.OCACC_SAMPLE;

  // ---------- shared PowerLine parser ----------
  // Accepts e.g. "ENR 4127", "NTF 4127 540", "ARR 4127", "DPT 4127".
  // Returns { ok, message } and mutates the passed unit list in place.
  // Commands that only log (COM/COS/RE/CAN/OD/RSW/EMOV/OTF/FRT/ADDC)
  // are accepted and recorded, not rejected — a trainee should not be
  // marked wrong for a real command the trainer does not simulate yet.
  function runPowerline(raw, units, logEl, onScore) {
    const parts = raw.trim().split(/\s+/).filter(Boolean);
    if (parts.length < 2) return { ok: false, message: 'Usage: <COMMAND> <UNIT> [INCIDENT]. Try “ENR 4127”.' };
    const cmd = parts[0].toUpperCase();
    const unitId = parts[1].toUpperCase();
    const incidentId = parts[2] || null;
    if (!S.powerlineCommands.includes(cmd)) {
      return { ok: false, message: `Unknown command “${esc(cmd)}”. Known: ${S.powerlineCommands.join(', ')}.` };
    }
    const unit = units.find((u) => u.id.toUpperCase() === unitId);
    if (!unit) return { ok: false, message: `Unit ${esc(unitId)} is not in this training set.` };

    // Lifecycle commands move the unit; everything else is logged.
    const lifecycleCmds = { ENR: 'ENR', NTF: 'NTF', ARR: 'ARR', DPT: 'DPT', STG: 'STG', PTC: 'PTC', ARD: 'ARD', TOC: 'TOC' };
    if (lifecycleCmds[cmd]) {
      const from = unit.status;
      unit.status = lifecycleCmds[cmd];
      if (incidentId) unit.incident = incidentId;
      if (cmd === 'TOC') { unit.status = 'AVA'; delete unit.incident; } // TOC returns the unit to available
      const msg = `${unit.id}: ${from} → ${unit.status}${incidentId ? ` (incident ${incidentId})` : ''}`;
      logLine(logEl, msg);
      if (onScore) onScore(true);
      return { ok: true, message: msg };
    }
    const msg = `${cmd} ${unit.id}${incidentId ? ` ${incidentId}` : ''} — logged (not simulated in v1).`;
    logLine(logEl, msg);
    if (onScore) onScore(true);
    return { ok: true, message: msg };
  }

  // ---------- Incident Fundamentals ----------
  function initIncident() {
    // Units: the verified Incident set from sample-data.js (deep copy so
    // a reset restores the original statuses).
    let units = JSON.parse(JSON.stringify(S.cad.incident.units));
    const incidents = S.cad.incident.incidents;
    let correct = 0, mistakes = 0;

    const renderUnits = () => {
      $('f-units').innerHTML = units.map((u) =>
        `<tr><td><strong>${esc(u.id)}</strong></td><td>${esc(u.status)}</td>` +
        `<td>${esc(u.incident || '—')}</td><td>${esc(u.location)}</td><td>${esc(u.crew)}</td></tr>`).join('');
      $('f-counts').textContent = `Units: ${units.length} · Available: ${units.filter((u) => u.status === 'AVA').length} · On incidents: ${units.filter((u) => u.incident).length}`;
    };
    $('f-pending').innerHTML = incidents.map((i) =>
      `<li><strong>#${esc(i.id)}</strong> — ${esc(i.address)} · ${esc(i.code)} · ${esc(i.priority)}</li>`).join('');

    const score = (ok) => {
      if (ok) correct++; else mistakes++;
      $('f-score').textContent = `Correct: ${correct} · Mistakes: ${mistakes}`;
    };

    $('f-pl-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('f-pl-input');
      const res = runPowerline(input.value, units, $('f-log'), score);
      if (!res.ok) score(false);
      $('f-pl-feedback').textContent = res.message;
      $('f-pl-feedback').className = res.ok ? 'good' : 'bad';
      renderUnits();
      input.value = '';
      input.focus();
    });
    $('f-reset').onclick = () => {
      units = JSON.parse(JSON.stringify(S.cad.incident.units));
      correct = 0; mistakes = 0;
      $('f-score').textContent = 'Correct: 0 · Mistakes: 0';
      $('f-log').textContent = '';
      $('f-pl-feedback').textContent = '';
      renderUnits();
      logLine($('f-log'), 'Trainer reset. Units restored to their starting statuses.');
    };

    // Stages panel: the colleague's close button did not work. Ours is a
    // real <button>, closes on click AND on Escape, and stays closed.
    const stages = $('f-stages');
    const closeStages = () => stages.classList.add('hidden');
    $('f-stages-close').onclick = closeStages;
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeStages(); });
    $('f-stages-show').onclick = () => stages.classList.remove('hidden');

    // Geography mini-quiz on this page (same geo data, one question at a time).
    let quizTarget = null, quizGuess = null;
    const qmap = createMap('f-quiz-map', S.mapViews.ottawa);
    let qMarker = null, qAnswer = null;
    const nextQuiz = () => {
      quizTarget = sample(GEO, 1)[0]; quizGuess = null;
      if (qMarker) { qmap.removeLayer(qMarker); qMarker = null; }
      if (qAnswer) { qmap.removeLayer(qAnswer); qAnswer = null; }
      $('f-quiz-q').innerHTML = `<strong>Find: ${esc(quizTarget.name)}</strong> — click the map, then Confirm.`;
      $('f-quiz-feedback').textContent = '';
    };
    if (qmap) {
      qmap.on('click', (e) => {
        quizGuess = e.latlng;
        if (qMarker) qmap.removeLayer(qMarker);
        qMarker = L.marker([e.latlng.lat, e.latlng.lng]).addTo(qmap).bindPopup('Your guess').openPopup();
      });
    }
    $('f-quiz-confirm').onclick = () => {
      if (!quizTarget || !quizGuess) { $('f-quiz-feedback').textContent = 'Click the map first.'; return; }
      const d = distanceKm(quizGuess.lat, quizGuess.lng, quizTarget.lat, quizTarget.lng);
      const ok = d <= 2.0;
      $('f-quiz-feedback').innerHTML = ok
        ? `<span class="good">Correct — ${d.toFixed(2)} km away.</span> ${esc(quizTarget.name)} is at ${esc(quizTarget.intersection)}.`
        : `<span class="bad">${d.toFixed(2)} km away.</span> ${esc(quizTarget.name)} is at ${esc(quizTarget.intersection)}.`;
      if (qAnswer) qmap.removeLayer(qAnswer);
      qAnswer = L.marker([quizTarget.lat, quizTarget.lng]).addTo(qmap)
        .bindPopup(`<strong>${esc(quizTarget.name)}</strong><br>${esc(quizTarget.intersection)}`).openPopup();
    };
    $('f-quiz-next').onclick = nextQuiz;

    // 10-2000 radio: real talkgroups, training simulation only.
    // There is NO real alarm behind this button — it only writes to the log.
    $('f-talkgroups').innerHTML = S.talkgroups.map((t) => `<option>${esc(t)}</option>`).join('');
    $('f-102000').onclick = () => {
      const tg = $('f-talkgroups').value;
      logLine($('f-log'), `SIMULATED 10-2000 (training only, nothing transmitted) on ${tg}. Trainee would now follow the 10-2000 procedure.`);
      $('f-pl-feedback').textContent = `Simulated 10-2000 on ${tg} — training only, no alarm was sent.`;
      $('f-pl-feedback').className = '';
    };

    renderUnits();
    nextQuiz();
    logLine($('f-log'), 'Basics trainer ready. Lifecycle: ' + S.lifecycle.join(' → '));
  }

  // ---------- Regional / Alpha Fundamentals ----------
  function initRegion(kind) {
    // kind: 'regional' (SDG & Prescott-Russell) or 'alpha' (Ottawa wards)
    const isRegional = kind === 'regional';
    const info = S.bases[kind];
    const bounds = isRegional ? S.mapViews.regional : S.mapViews.alpha;
    // Markers come from verified geo data only: rural towns for Regional,
    // neighbourhoods for Alpha. No invented base coordinates.
    const markers = isRegional
      ? GEO.filter((e) => e.category === 'rural_towns')
      : GEO.filter((e) => e.category === 'neighborhoods');
    $('r-sectors').innerHTML = info.sectors.map((s) => `<li>${esc(s)}</li>`).join('') +
      `<li><em>${esc(info.note)}</em></li>`;
    $('r-count').textContent = `${isRegional ? 'Regional' : 'Alpha'} bases (verified count): ${info.count} — coordinates TO-BE-IMPORTED. Markers below are verified geo-data places, not bases.`;

    const map = createMap('r-map', bounds);
    if (map) {
      markers.forEach((e) => {
        L.marker([e.lat, e.lng]).addTo(map)
          .bindPopup(`<strong>${esc(e.name)}</strong><br>${esc(e.intersection)}`);
      });
      // Fit exactly to the markers actually drawn (belt-and-braces on top
      // of the fitted bounds — this is the Alpha zoom fix).
      map.fitBounds(L.latLngBounds(markers.map((e) => [e.lat, e.lng])).pad(0.15));
    }

    // Roads quiz: Regional uses rural towns + roadways; Alpha uses
    // neighbourhoods + landmarks (Ottawa roads quiz, same format).
    const quizPool = isRegional
      ? GEO.filter((e) => e.category === 'rural_towns' || e.category === 'roadways')
      : GEO.filter((e) => e.category === 'neighborhoods' || e.category === 'landmarks');
    let target = null;
    const nextQ = () => {
      target = sample(quizPool, 1)[0];
      $('r-quiz-q').innerHTML = `<strong>Find: ${esc(target.name)}</strong> — which major intersection is here?`;
      const box = $('r-quiz-options');
      box.innerHTML = '';
      shuffle([target, ...sample(GEO.filter((e) => e !== target), 3)]).forEach((opt) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'secondary'; b.textContent = opt.intersection;
        b.onclick = () => {
          const right = opt === target;
          $('r-quiz-feedback').innerHTML = right
            ? `<span class="good">Correct.</span> ${esc(target.name)} — ${esc(target.intersection)}.`
            : `<span class="bad">Not quite.</span> ${esc(target.name)} — ${esc(target.intersection)}.`;
          nextQ();
        };
        box.appendChild(b);
      });
    };
    nextQ();

    // Deployment planner: shift selector + a PowerLine-style post command.
    // Posts are the verified geo places; the ENP command is the verified
    // format from the colleague site (ENP <unit> <post>).
    $('r-shift').onchange = () => {
      $('r-deploy-feedback').textContent =
        `Shift: ${$('r-shift').value}. ${markers.length} verified places on the map for this region. Crews are a training plan, not a live roster — no crew data was shared.`;
    };
    $('r-deploy-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const cmd = $('r-deploy-input').value.trim();
      const m = cmd.match(/^ENP\s+(\S+)\s+(\S+)/i);
      $('r-deploy-feedback').textContent = m
        ? `Logged: unit ${m[1].toUpperCase()} posted to ${m[2].toUpperCase()} (training only).`
        : 'Use the format “ENP <unit> <post>”, e.g. ENP 4172 SDCOR.';
      logLine($('r-log'), `Deployment: ${cmd}`);
      $('r-deploy-input').value = '';
    });
    logLine($('r-log'), `${isRegional ? 'Regional' : 'Alpha'} fundamentals ready. Sectors: ${info.sectors.join(', ')}.`);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const page = document.body.dataset.page;
    if (page === 'incident') initIncident();
    if (page === 'regional' || page === 'alpha') initRegion(page);
  });
})();
