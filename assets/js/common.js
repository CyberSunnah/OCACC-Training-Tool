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

  // Expose the helpers under one namespace so page scripts stay readable.
  window.OCACC = { $, shuffle, sample, distanceKm, normalize, pointInPolygon, createMap, logLine, esc, findUnit };
})();
