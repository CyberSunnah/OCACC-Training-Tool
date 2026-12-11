// OCACC Training Tool — shared helpers
// Plain JS, no build step. Every page loads geo-data.js (data) first,
// then sample-data.js, then this file, then its own page script.

(function () {
  'use strict';

  /** Shortcut for document.getElementById. Returns null if missing. */
  function $(id) { return document.getElementById(id); }

  /** Fisher-Yates shuffle; returns a NEW array, never mutates the input. */
  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /** Pick n distinct random items from an array (or fewer if it is short). */
  function sample(arr, n) { return shuffle(arr).slice(0, Math.min(n, arr.length)); }

  /** Great-circle distance in km between two lat/lng points. */
  function distanceKm(lat1, lon1, lat2, lon2) {
    const R = 6371; // Earth radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  /** Normalise text for forgiving answer matching (case, spaces, punctuation). */
  function normalize(str) {
    return String(str || '').toLowerCase().replace(/[^a-z0-9&]/g, '').trim();
  }

  /** True when a lat/lng point lies inside a polygon (ray-casting). */
  function pointInPolygon(point, polygon) {
    if (!polygon || polygon.length < 3) return false;
    const [x, y] = point; // [lat, lng]
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [xi, yi] = polygon[i];
      const [xj, yj] = polygon[j];
      const crosses = (yi > y) !== (yj > y) &&
        x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
      if (crosses) inside = !inside;
    }
    return inside;
  }

  /**
   * Create a Leaflet map in `elementId`, fitted to `bounds`.
   * `bounds` is [[sLat, wLng], [nLat, eLng]]; pass null to use the
   * default Ottawa view. Returns the L.Map, or null if Leaflet
   * failed to load (offline CDN).
   */
  function createMap(elementId, bounds) {
    const el = $(elementId);
    if (!el) return null;
    if (typeof L === 'undefined') {
      el.textContent = 'Map unavailable — check your connection and reload.';
      return null;
    }
    const map = L.map(elementId, { zoomControl: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    if (bounds) map.fitBounds(bounds);
    else map.setView([45.42, -75.69], 11); // Ottawa centre, default fallback
    // Leaflet inside a hidden tab / freshly built layout needs a nudge.
    setTimeout(() => map.invalidateSize(), 250);
    return map;
  }

  /** Append a timestamped line to a <pre class="log"> element. */
  function logLine(logEl, text) {
    if (!logEl) return;
    const time = new Date().toLocaleTimeString();
    logEl.textContent += `[${time}] ${text}\n`;
    logEl.scrollTop = logEl.scrollHeight;
  }

  /** Escape text before injecting it into innerHTML (prevents broken markup). */
  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  /** Find a unit by the number alone ("4115"), the full id ("PTU-4115",
   *  "ATU4115") or the type + number ("PTU 4115"). PowerLine users only
   *  ever have to type the numbers. Returns the unit or undefined. */
  function findUnit(units, token) {
    const digits = String(token || '').replace(/\D/g, '');
    if (!digits) return undefined;
    return units.find((u) => String(u.id).replace(/\D/g, '') === digits);
  }

  /**
   * Command history for a PowerLine input. Keeps the last 10 commands
   * (per input, in localStorage), shown in a dropdown under the input.
   * Open it with the ▾ button or the Down arrow key; Up/Down move
   * through the list, Enter fills the input with the selected command,
   * Escape closes it, clicking an entry fills the input. Every command
   * submitted through the input's form is recorded automatically.
   * Returns { record, list } for tests/debugging.
   */
  function attachCommandHistory(inputEl, storageKey) {
    if (!inputEl || inputEl._historyAttached) return null;
    inputEl._historyAttached = true;
    const KEY = storageKey || ('ocacc-pl-history-' + (inputEl.id || 'pl'));
    const MAX = 10;
    const load = () => {
      try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; }
      catch (e) { return []; }
    };
    const save = (list) => {
      try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch (e) { /* storage unavailable */ }
    };
    let list = load();
    let open = false, sel = -1;

    // The input and its history button sit in one row; the dropdown
    // hangs off that row. If the page already wrapped the input in a
    // .pl-row, reuse it; otherwise build the row around the input.
    let row = inputEl.closest('.pl-row');
    if (!row) {
      row = document.createElement('span');
      row.className = 'pl-input-row';
      inputEl.before(row);
      row.appendChild(inputEl);
      const form = inputEl.form;
      if (form) {
        const btn = form.querySelector('button[type="submit"]');
        if (btn && btn.parentElement === form) row.appendChild(btn);
      }
    }
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'pl-history-btn'; btn.textContent = '▾';
    btn.setAttribute('aria-label', 'Command history');
    btn.title = 'Command history — Down arrow';
    inputEl.after(btn);
    const drop = document.createElement('ul');
    drop.className = 'pl-history hidden';
    drop.setAttribute('role', 'listbox');
    row.appendChild(drop);

    function render() {
      drop.innerHTML = list.length
        ? list.map((c, i) => `<li role="option" data-i="${i}" class="${i === sel ? 'sel' : ''}">${esc(c)}</li>`).join('')
        : '<li class="empty">No commands yet.</li>';
    }
    function openList() { open = true; sel = list.length ? 0 : -1; render(); drop.classList.remove('hidden'); }
    function closeList() { open = false; sel = -1; drop.classList.add('hidden'); }
    function toggleList() { open ? closeList() : openList(); }
    function record(cmd) {
      const c = String(cmd || '').trim();
      if (!c) return;
      if (list[0] === c) return; // skip consecutive duplicates
      list = [c, ...list.filter((x) => x !== c)].slice(0, MAX);
      save(list);
      if (open) render();
    }
    // Record every command submitted through the input's form. This
    // listener is registered before the page's own submit handler, so
    // it reads the value before the page clears the input.
    if (inputEl.form) {
      inputEl.form.addEventListener('submit', () => record(inputEl.value));
    }
    btn.addEventListener('click', (e) => { e.stopPropagation(); toggleList(); inputEl.focus(); });
    drop.addEventListener('click', (e) => {
      const li = e.target.closest('li[data-i]');
      if (!li) return;
      inputEl.value = list[Number(li.dataset.i)];
      closeList();
      inputEl.focus();
    });
    document.addEventListener('click', (e) => {
      if (open && !row.contains(e.target)) closeList();
    });
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!open) { openList(); return; }
        sel = Math.min(sel + 1, list.length - 1);
        render();
      } else if (e.key === 'ArrowUp') {
        if (!open) return;
        e.preventDefault();
        sel = Math.max(sel - 1, 0);
        render();
      } else if (e.key === 'Enter' && open && sel >= 0) {
        // Pick the highlighted command into the input instead of
        // submitting it — press Enter again to send it.
        e.preventDefault();
        inputEl.value = list[sel];
        closeList();
      } else if (e.key === 'Escape') {
        closeList();
      }
    });
    render();
    return { record, get list() { return list.slice(); } };
  }

  // Expose the helpers under one namespace so page scripts stay readable.
  window.OCACC = { $, shuffle, sample, distanceKm, normalize, pointInPolygon, createMap, logLine, esc, findUnit, attachCommandHistory };
})();
