// OCACC Training Tool — simulated CAD pages logic (v1)
// One file drives cad/incident.html, cad/regional.html and cad/alpha.html.
// Each page sets <body data-cad="incident|regional|alpha"> and gets its OWN
// dataset from data/sample-data.js — the colleague bug (all three CADs
// showing the same Ottawa units/incidents) is fixed by construction.
// Status-bar counts are always computed from the live state, never
// hard-coded, so the footer can never disagree with the panes.

(function () {
  'use strict';
  const { $, shuffle, distanceKm, normalize, createMap, logLine, esc } = window.OCACC;
  const S = window.OCACC_SAMPLE;
  const GEO = window.OCACC_GEO || [];

  /** Approximate map position for an incident address: if the address
   *  names a verified geo place (e.g. "Kanata", "Casselman"), use that
   *  place's centre; otherwise fall back to Ottawa centre. The marker
   *  popup says the position is approximate. */
  function incidentLatLng(incident) {
    const hit = GEO.find((e) => incident.address.toLowerCase().includes(e.name.toLowerCase()));
    return hit ? [hit.lat, hit.lng] : [45.42, -75.69];
  }

  function initCad() {
    const key = document.body.dataset.cad;
    const def = S.cad[key];
    // Deep copy: each page owns its state; nothing leaks between CADs.
    let units = JSON.parse(JSON.stringify(def.units));
    let incidents = JSON.parse(JSON.stringify(def.incidents));
    let correct = 0, mistakes = 0, notifications = 0;
    let activeTab = 'assigned';
    let scenario = null;
    let map = null, unitMarkers = [], incidentMarkers = [];

    $('cad-source').textContent = `Dataset: ${def.source}`;

    // ---------- rendering (single source of truth = units/incidents) ----------
    function renderAll() {
      // Units table
      $('cad-units').innerHTML = units.map((u) =>
        `<tr><td><strong>${esc(u.id)}</strong></td><td>${esc(u.status)}</td>` +
        `<td>${esc(u.incident || '—')}</td><td>${esc(u.location)}</td><td>${esc(u.crew)}</td></tr>`).join('');
      // Pending + Low Acuity panes
      const pending = incidents.filter((i) => i.status === 'Pending');
      const low = pending.filter((i) => i.priority === 'Low Acuity');
      const high = pending.filter((i) => i.priority !== 'Low Acuity');
      $('cad-pending').innerHTML = high.map((i) =>
        `<li><strong>#${esc(i.id)}</strong> — ${esc(i.address)} · ${esc(i.code)}</li>`).join('') || '<li>None pending.</li>';
      $('cad-low').innerHTML = low.map((i) =>
        `<li><strong>#${esc(i.id)}</strong> — ${esc(i.address)} · ${esc(i.code)}</li>`).join('') || '<li>None.</li>';
      // Assigned tab = incidents with a unit attached; SCAD = full list.
      const assigned = incidents.filter((i) => units.some((u) => u.incident === i.id));
      $('tab-assigned').innerHTML = assigned.map((i) =>
        `<li><strong>#${esc(i.id)}</strong> — ${esc(i.address)} · units: ${units.filter((u) => u.incident === i.id).map((u) => esc(u.id)).join(', ')}</li>`).join('') || '<li>No units assigned yet — use NTF &lt;unit&gt; &lt;incident&gt; in a PowerLine.</li>';
      $('tab-scad').innerHTML = incidents.map((i) =>
        `<li><strong>#${esc(i.id)}</strong> — ${esc(i.address)} · ${esc(i.code)} · ${esc(i.status)}</li>`).join('');
      // Status bar: computed, so it always matches the panes above.
      const active = units.filter((u) => u.status !== 'AVA').length;
      $('cad-status').textContent =
        `Ready${scenario ? ` · Scenario ${scenario}` : ''} | Units: ${units.length} | Active units: ${active} | ` +
        `Incidents: ${incidents.length} | Pending: ${pending.length} | Correct: ${correct} | Mistakes: ${mistakes} | Notifications: ${notifications}`;
      renderMapMarkers();
    }

    function renderMapMarkers() {
      if (!map) return;
      unitMarkers.forEach((m) => map.removeLayer(m));
      incidentMarkers.forEach((m) => map.removeLayer(m));
      unitMarkers = units.map((u) => {
        // Unit position: approximate, from its location text if it names
        // a geo place, else Ottawa centre. Popup says so.
        const hit = GEO.find((e) => u.location.toLowerCase().includes(e.name.toLowerCase()));
        const pos = hit ? [hit.lat, hit.lng] : [45.42, -75.69];
        return L.marker(pos, {
          icon: L.divIcon({ className: '', html: `<div style="background:#0b5fa5;color:#fff;border-radius:4px;padding:2px 6px;font-weight:700;font-size:12px;">▲ ${esc(u.id)}</div>` })
        }).addTo(map).bindPopup(`<strong>Unit ${esc(u.id)}</strong><br>Status: ${esc(u.status)}<br>${esc(u.location)}<br><em>Position approximate (training)</em>`);
      });
      incidentMarkers = incidents.filter((i) => i.status === 'Pending').map((i) => {
        const pos = incidentLatLng(i);
        return L.marker(pos, {
          icon: L.divIcon({ className: '', html: `<div style="background:#b3261e;color:#fff;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:11px;">#${esc(i.id)}</div>` })
        }).addTo(map).bindPopup(`<strong>#${esc(i.id)}</strong><br>${esc(i.address)}<br>${esc(i.code)}<br><em>Position approximate (training)</em>`);
      });
    }

    // ---------- PowerLine handling (shared by all three PowerLines) ----------
    function handlePowerline(inputEl, feedbackEl) {
      const raw = inputEl.value.trim();
      if (!raw) return;
      const parts = raw.split(/\s+/).filter(Boolean);
      const cmd = parts[0].toUpperCase();
      const unitId = (parts[1] || '').toUpperCase();
      const incidentId = parts[2] || null;
      const unit = units.find((u) => u.id.toUpperCase() === unitId);
      let ok = true, msg = '';
      if (!S.powerlineCommands.includes(cmd)) {
        ok = false; msg = `Unknown command “${esc(cmd)}”. Known: ${S.powerlineCommands.join(', ')}.`;
      } else if (!unit) {
        ok = false; msg = `Unit ${esc(unitId)} is not in this ${def.label} training set.`;
      } else if (['ENR', 'NTF', 'ARR', 'DPT', 'STG', 'PTC', 'ARD'].includes(cmd)) {
        const from = unit.status;
        unit.status = cmd;
        if (incidentId) {
          const inc = incidents.find((i) => i.id === incidentId);
          if (!inc) { ok = false; msg = `Incident ${esc(incidentId)} is not in this ${def.label} training set.`; unit.status = from; }
          else { unit.incident = incidentId; inc.status = 'Assigned'; }
        }
        if (ok) msg = `${unit.id}: ${from} → ${unit.status}${incidentId ? ` (incident ${incidentId})` : ''}`;
      } else if (cmd === 'TOC') {
        unit.status = 'AVA'; delete unit.incident; msg = `${unit.id}: returned to AVA.`;
      } else {
        msg = `${cmd} ${unit.id} — logged (not simulated in v1).`;
      }
      if (ok) { correct++; notifications++; } else mistakes++;
      logLine($('cad-log'), `${raw} — ${msg.replace(/<[^>]+>/g, '')}`);
      feedbackEl.textContent = msg;
      feedbackEl.className = ok ? 'good' : 'bad';
      inputEl.value = '';
      renderAll();
    }

    // ---------- tabs ----------
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b === btn ? 'true' : 'false'));
        ['assigned', 'scad', 'calltaker'].forEach((t) => $(`tab-${t}`).classList.toggle('hidden', t !== activeTab));
        if (map) setTimeout(() => map.invalidateSize(), 100);
      });
    });

    // ---------- scenario buttons (PL3) ----------
    document.querySelectorAll('[data-scenario]').forEach((btn) => {
      btn.addEventListener('click', () => {
        scenario = btn.dataset.scenario;
        const inc = incidents[Number(scenario) - 1];
        logLine($('cad-log'), `Scenario ${scenario} selected: ${inc ? `#${inc.id} — ${inc.address} (${inc.code})` : 'no incident for this scenario'}.`);
        $('cad-scenario-note').textContent = inc
          ? `Scenario ${scenario}: #${inc.id} — ${inc.address} · ${inc.code}. Dispatch a unit with NTF <unit> ${inc.id}, then ENR / ARR it.`
          : `Scenario ${scenario}: no incident defined for this scenario yet.`;
        renderAll();
      });
    });

    // ---------- PPS audio: no file was shared, so this is an honest stub ----------
    $('cad-pps').onclick = () => {
      logLine($('cad-log'), 'PPS audio: no audio file was shared for v1 — player is a placeholder. Add a PPS file later to enable playback.');
      $('cad-pps-note').textContent = 'No PPS audio file in v1 — placeholder only.';
    };
    $('cad-reset').onclick = () => {
      units = JSON.parse(JSON.stringify(def.units));
      incidents = JSON.parse(JSON.stringify(def.incidents));
      correct = 0; mistakes = 0; notifications = 0; scenario = null;
      $('cad-scenario-note').textContent = '';
      $('cad-log').textContent = '';
      logLine($('cad-log'), 'CAD reset — units and incidents restored. (Training data only; nothing was sent anywhere.)');
      renderAll();
    };

    // ---------- CALLTAKER tab: functional intake, adds to this CAD ----------
    $('cad-ctk-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const address = $('cad-ctk-address').value.trim();
      const complaint = $('cad-ctk-complaint').value.trim();
      if (!address || !complaint) {
        $('cad-ctk-feedback').textContent = 'Address and chief complaint are required.';
        return;
      }
      const maxId = Math.max(0, ...incidents.map((i) => parseInt(i.id, 10) || 0));
      const id = String(maxId + 1);
      incidents.push({ id, address, code: complaint, priority: $('cad-ctk-priority').value, plan: '—', status: 'Pending' });
      notifications++;
      logLine($('cad-log'), `CALLTAKER created #${id}: ${address} — ${complaint}. Added to Pending.`);
      $('cad-ctk-feedback').textContent = `#${id} created and added to Pending Incidents. Training data only.`;
      e.target.reset();
      renderAll();
    });

    // ---------- wire up the three PowerLines ----------
    ['1', '2', '3'].forEach((n) => {
      $(`cad-pl${n}-form`).addEventListener('submit', (e) => {
        e.preventDefault();
        handlePowerline($(`cad-pl${n}-input`), $(`cad-pl${n}-feedback`));
        $(`cad-pl${n}-input`).focus();
      });
    });

    // ---------- map: fitted to THIS area's own bounds ----------
    const bounds = key === 'regional' ? S.mapViews.regional : S.mapViews.ottawa;
    map = createMap('cad-map', bounds);
    renderAll();
    logLine($('cad-log'), `${def.label} simulated CAD ready. Lifecycle: ${S.lifecycle.join(' → ')}. Commands: ${S.powerlineCommands.join(', ')}. Press F12 in the real CAD to focus a PowerLine; here, click any PowerLine box.`);
  }

  document.addEventListener('DOMContentLoaded', initCad);
})();
