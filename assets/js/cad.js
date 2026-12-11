// OCACC Training Tool — simulated CAD pages logic
// One file drives cad/incident.html, cad/regional.html and cad/alpha.html.
// Each page sets <body data-cad="incident|regional|alpha"> and gets its own
// dataset from data/sample-data.js. Status-bar counts are computed from
// the live state on every render, never hard-coded.

(function () {
  'use strict';
  const { $, shuffle, distanceKm, normalize, createMap, logLine, esc, findUnit } = window.OCACC;
  const S = window.OCACC_SAMPLE;
  const GEO = window.OCACC_GEO || [];

  /** Map position for an incident address: if the address names a geo
   *  place (e.g. "Kanata", "Casselman"), use that place's centre;
   *  otherwise fall back to Ottawa centre. */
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
      // Status bar, computed from live state so it always matches the panes.
      const active = units.filter((u) => u.status !== 'AVA').length;
      $('cad-status').textContent =
        `Ready${scenario ? ` · Scenario ${scenario}` : ''} | Units: ${units.length} | Active units: ${active} | ` +
        `Incidents: ${incidents.length} | Pending: ${pending.length} | Correct: ${correct} | Mistakes: ${mistakes} | Notifications: ${notifications}`;
      $('cad-notif').textContent = notifications === 0
        ? 'No active notifications.'
        : `${notifications} notification${notifications === 1 ? '' : 's'} this session.`;
      renderMapMarkers();
    }

    function renderMapMarkers() {
      if (!map) return;
      unitMarkers.forEach((m) => map.removeLayer(m));
      incidentMarkers.forEach((m) => map.removeLayer(m));
      // Status colours for the unit dot: available / on a call / on scene.
      const statusColour = { AVA: '#2e9e5b', NTF: '#e8a13a', ENR: '#e8a13a', STG: '#e8a13a', ARR: '#4a90d9', PTC: '#4a90d9', DPT: '#4a90d9', ARD: '#4a90d9', TOC: '#2e9e5b' };
      unitMarkers = units.map((u, idx) => {
        // Unit position: its location text if it names a geo place,
        // else Ottawa centre — then spread outwards from that centre.
        // Units and incidents share the same place centres (e.g. Kanata
        // for both PTU-4115 and #701), so without this offset they stack
        // exactly on top of each other and the unit label is hidden
        // behind the incident circle. Golden-angle spread (~1 km)
        // keeps every unit readable and near its real place.
        const hit = GEO.find((e) => u.location.toLowerCase().includes(e.name.toLowerCase()));
        const base = hit ? [hit.lat, hit.lng] : [45.42, -75.69];
        const angle = idx * 2.399963; // golden angle, radians
        const pos = [base[0] + Math.sin(angle) * 0.012, base[1] + Math.cos(angle) * 0.018];
        const dot = statusColour[u.status] || '#2e9e5b';
        return L.marker(pos, {
          icon: L.divIcon({ className: '', html: `<div class="map-unit"><span class="dot" style="background:${dot}"></span>▲ ${esc(u.id)} · ${esc(u.status)}</div>` })
        }).addTo(map).bindPopup(`<strong>Unit ${esc(u.id)}</strong><br>Status: ${esc(u.status)}<br>${esc(u.location)}`);
      });
      incidentMarkers = incidents.filter((i) => i.status === 'Pending').map((i) => {
        // Incidents stay exactly on their place centre; units are the
        // ones offset, so the red circle never covers a unit label.
        const pos = incidentLatLng(i);
        return L.marker(pos, {
          icon: L.divIcon({ className: '', html: `<div class="map-incident">#${esc(i.id)}</div>` })
        }).addTo(map).bindPopup(`<strong>#${esc(i.id)}</strong><br>${esc(i.address)}<br>${esc(i.code)}`);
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
      // Unit by number alone: "ENR 4115" finds PTU-4115 (findUnit
      // strips the PTU/ATU prefix). Full ids still work too.
      const unit = findUnit(units, unitId);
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
        msg = `${cmd} ${unit.id} — logged.`;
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
          ? `Scenario ${scenario}: #${inc.id} — ${inc.address} · ${inc.code}`
          : `Scenario ${scenario}: no incident.`;
        renderAll();
      });
    });

    // ---------- PPS audio: disabled until an audio file is added ----------
    $('cad-reset').onclick = () => {
      units = JSON.parse(JSON.stringify(def.units));
      incidents = JSON.parse(JSON.stringify(def.incidents));
      correct = 0; mistakes = 0; notifications = 0; scenario = null;
      $('cad-scenario-note').textContent = '';
      $('cad-log').textContent = '';
      logLine($('cad-log'), 'CAD reset — units and incidents restored.');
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
      $('cad-ctk-feedback').textContent = `#${id} created and added to Pending Incidents.`;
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

    // F12 focuses the PowerLines: first press focuses PL1, each further
    // press moves to the next one (PL1 → PL2 → PL3 → PL1 …). Prevents
    // the browser's default F12 (dev tools) while on a CAD page.
    const plInputs = ['1', '2', '3'].map((n) => $(`cad-pl${n}-input`));
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'F12') return;
      e.preventDefault();
      const idx = plInputs.indexOf(document.activeElement);
      plInputs[idx === -1 ? 0 : (idx + 1) % plInputs.length].focus();
    });

    // ---------- map: fitted to THIS area's own bounds ----------
    const bounds = key === 'regional' ? S.mapViews.regional : S.mapViews.ottawa;
    map = createMap('cad-map', bounds);
    renderAll();
    logLine($('cad-log'), `${def.label} simulated CAD ready. Lifecycle: ${S.lifecycle.join(' → ')}.`);
  }

  document.addEventListener('DOMContentLoaded', initCad);
})();
