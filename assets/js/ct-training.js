// OCACC Training Tool — CT Training page logic (v1)
// Two drills share the verified 70-entry geography (data/geo-data.js):
//  1. Geography drill in the 4 modes from Ibrahim's old tool:
//     Full Eval Practice, Study & Learn, Multiple Choice, Full Map Matching.
//  2. Call-taking address drill: given an intersection, name the area.
// Plus a functional CALLTAKER intake pane (not an empty tab).

(function () {
  'use strict';
  const { $, shuffle, sample, distanceKm, normalize, pointInPolygon, createMap, logLine, esc } = window.OCACC;
  const GEO = window.OCACC_GEO || [];

  // ---------- shared state ----------
  let map = null;            // Leaflet map for the geography drill
  let targetLayer = null;    // polygon / polyline / marker showing the answer
  let guessMarker = null;    // marker the trainee dropped
  let current = null;        // current geography question (a GEO entry)
  let userGuess = null;      // {lat, lng} of the trainee's last map click
  let answered = false;      // true after Confirm, until Next
  let pool = [];             // entries left in this round (filtered by category)
  let correct = 0, mistakes = 0, answeredCount = 0;
  let blanksSet = [];        // entries used by the current Matching round
  let blanksLetters = {};    // entry name -> letter shown on the map

  // ---------- small helpers ----------
  function setFeedback(html, ok) {
    const el = $('ct-feedback');
    el.innerHTML = html;
    el.className = ok === true ? 'good' : ok === false ? 'bad' : '';
  }
  function updateScore() {
    $('ct-score').textContent = `Correct: ${correct} · Mistakes: ${mistakes} · Answered: ${answeredCount}`;
    const avg = answeredCount ? Math.round((correct / answeredCount) * 100) : 0;
    $('ct-avg').textContent = `Running score: ${avg}%`;
  }
  function currentPool() {
    const cat = $('ct-category').value;
    return cat === 'all' ? GEO.slice() : GEO.filter((e) => e.category === cat);
  }
  function clearMapLayers() {
    if (targetLayer) { map.removeLayer(targetLayer); targetLayer = null; }
    if (guessMarker) { map.removeLayer(guessMarker); guessMarker = null; }
    // Matching-round letter markers are kept in a layer group.
    if (window.__ctBlanksLayer) { map.removeLayer(window.__ctBlanksLayer); window.__ctBlanksLayer = null; }
  }
  /** Draw an entry on the map: polygon, polyline, or a plain marker. */
  function drawEntry(entry, style) {
    if (entry.polygon) return L.polygon(entry.polygon, style).addTo(map);
    if (entry.polyline) return L.polyline(entry.polyline, style).addTo(map);
    return L.marker([entry.lat, entry.lng]).addTo(map);
  }

  // ---------- geography drill ----------
  function startRound() {
    pool = shuffle(currentPool());
    correct = 0; mistakes = 0; answeredCount = 0;
    $('ct-blanks').classList.add('hidden');
    $('ct-mc').classList.add('hidden');
    $('ct-eval-box').classList.add('hidden');
    updateScore();
    setFeedback('Round started. Answer the question, then press Confirm.', null);
    nextQuestion();
  }

  function nextQuestion() {
    const mode = $('ct-mode').value;
    clearMapLayers();
    answered = false; userGuess = null;
    $('ct-confirm').disabled = false;
    $('ct-hint').disabled = false;
    $('ct-intersection').value = '';
    if (!pool.length) pool = shuffle(currentPool()); // reshuffle when exhausted
    if (mode === 'blanks') return startBlanksRound();

    current = pool.pop();
    $('ct-mc').classList.add('hidden');
    $('ct-blanks').classList.add('hidden');
    $('ct-eval-box').classList.toggle('hidden', mode !== 'eval');

    // Question text per mode. Study shows the intersection as a clue;
    // Eval shows only the name (trainee must supply the intersection).
    let q = `<strong>Find: ${esc(current.name)}</strong> (${esc(current.category)})<br>Click the map where you think it is.`;
    if (mode === 'study') q += `<br>Clue — major intersection: <strong>${esc(current.intersection)}</strong>`;
    if (mode === 'eval') q += `<br>Type its major intersection below (e.g. Bank St &amp; Somerset St W).`;
    $('ct-question').innerHTML = q;

    if (mode === 'mc') {
      // Multiple Choice: pick the right intersection from 4 options.
      const options = shuffle([current, ...sample(GEO.filter((e) => e !== current), 3)]);
      const box = $('ct-mc');
      box.classList.remove('hidden');
      box.innerHTML = '<p>Which major intersection is in this area?</p>';
      options.forEach((opt) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'secondary'; b.textContent = opt.intersection;
        b.onclick = () => checkMultipleChoice(opt === current);
        box.appendChild(b);
      });
    }
  }

  /** Score a map click. Rural / roadway targets get a wider tolerance,
   *  matching the old tool (1.0 km ideal / 5.0 km max vs 0.25 / 2.0 km). */
  function scoreClick() {
    if (!current || !userGuess) return null;
    const dist = distanceKm(userGuess.lat, userGuess.lng, current.lat, current.lng);
    const rural = current.category === 'rural_towns' || current.category === 'roadways';
    const ideal = rural ? 1.0 : 0.25, max = rural ? 5.0 : 2.0;
    const pct = dist <= ideal ? 100 : dist >= max ? 0 : Math.round(100 * (1 - (dist - ideal) / (max - ideal)));
    const inside = current.polygon ? pointInPolygon([userGuess.lat, userGuess.lng], current.polygon) : null;
    return { dist, pct, inside };
  }

  function confirmAnswer() {
    const mode = $('ct-mode').value;
    if (answered || !current) return;
    if (mode === 'blanks') return; // blanks has its own Check button
    if (!userGuess) { setFeedback('Click the map first, then Confirm.', false); return; }

    const result = scoreClick();
    let ok = result.pct >= 70;
    let text = `You were <strong>${result.dist.toFixed(2)} km</strong> away — map score ${result.pct}%.`;
    if (result.inside === true) text += ' Your pin was inside the area boundary.';
    if (result.inside === false) text += ' Your pin was outside the area boundary.';

    if (mode === 'eval') {
      // Eval also requires the intersection, in "A & B" format.
      const typed = $('ct-intersection').value.trim();
      const right = normalize(typed) === normalize(current.intersection);
      text += right
        ? ` Intersection correct: <strong>${esc(current.intersection)}</strong>.`
        : ` Intersection wrong — correct answer: <strong>${esc(current.intersection)}</strong> (you typed “${esc(typed || '—')}”).`;
      ok = ok && right;
    }
    if (mode === 'study') text += ` Major intersection: <strong>${esc(current.intersection)}</strong>.`;

    answered = true; answeredCount++;
    if (ok) correct++; else mistakes++;
    updateScore();
    setFeedback(text, ok);
    // Reveal the true location so the trainee learns from the miss.
    targetLayer = drawEntry(current, { color: '#1a7f4b', weight: 3, fillOpacity: 0.15 });
    targetLayer.bindPopup(`<strong>${esc(current.name)}</strong><br>${esc(current.intersection)}`).openPopup();
    map.fitBounds(targetLayer.getBounds ? targetLayer.getBounds() : L.latLngBounds([[current.lat, current.lng]]));
    $('ct-confirm').disabled = true;
  }

  function checkMultipleChoice(isRight) {
    if (answered) return;
    answered = true; answeredCount++;
    if (isRight) correct++; else mistakes++;
    updateScore();
    setFeedback(isRight
      ? `Correct — ${esc(current.name)} is at <strong>${esc(current.intersection)}</strong>. Now click its location on the map, then press Next.`
      : `Not quite — ${esc(current.name)} is at <strong>${esc(current.intersection)}</strong>. Click its location on the map, then press Next.`,
      isRight);
  }

  function revealHint() {
    if (!current || answered) return;
    // Hint: first street of the intersection only (same idea as the old tool).
    const firstStreet = current.intersection.split('&')[0].trim();
    setFeedback(`Hint: the intersection starts with <strong>${esc(firstStreet)}</strong>.`, null);
  }

  // ---------- Full Map Matching (blanks) ----------
  function startBlanksRound() {
    // 6 entries at a time; each gets a letter marker on the map.
    blanksSet = sample(currentPool(), 6);
    blanksLetters = {};
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const layer = L.layerGroup().addTo(map);
    window.__ctBlanksLayer = layer;
    blanksSet.forEach((entry, i) => {
      const letter = alphabet[i];
      blanksLetters[entry.name] = letter;
      const marker = L.marker([entry.lat, entry.lng], {
        icon: L.divIcon({ className: '', html: `<div style="background:#10222f;color:#fff;border-radius:50%;width:26px;height:26px;display:flex;align-items:center;justify-content:center;font-weight:700;">${letter}</div>` })
      }).addTo(layer);
      if (entry.polygon) L.polygon(entry.polygon, { color: '#0b5fa5', weight: 2, fillOpacity: 0.08 }).addTo(layer);
    });
    map.fitBounds(L.latLngBounds(blanksSet.map((e) => [e.lat, e.lng])).pad(0.2));
    $('ct-question').innerHTML = '<strong>Full Map Matching:</strong> match each place below to the letter on the map.';
    const box = $('ct-blanks');
    box.classList.remove('hidden');
    box.innerHTML = '';
    // Keep the <select> elements in an array (keyed by entry) instead of
    // looking them up by id later — entry names contain spaces and slashes,
    // which make id-based querySelector lookups fragile.
    const blankSelects = [];
    window.__ctBlankSelects = blankSelects;
    shuffle(blanksSet).forEach((entry) => {
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<label style="flex:2">${esc(entry.name)}</label>`;
      const sel = document.createElement('select');
      sel.innerHTML = '<option value="">— pick a letter —</option>' +
        blanksSet.map((_, i) => `<option value="${alphabet[i]}">${alphabet[i]}</option>`).join('');
      row.appendChild(sel);
      blankSelects.push({ entry, select: sel });
      box.appendChild(row);
    });
    const check = document.createElement('button');
    check.type = 'button'; check.textContent = 'Check matching';
    check.onclick = checkBlanks;
    box.appendChild(check);
  }

  function checkBlanks() {
    let right = 0;
    (window.__ctBlankSelects || []).forEach(({ entry, select }) => {
      if (select.value === blanksLetters[entry.name]) right++;
    });
    answeredCount++;
    const pct = Math.round((right / blanksSet.length) * 100);
    if (pct === 100) correct++; else mistakes++;
    updateScore();
    setFeedback(`Matching: ${right} of ${blanksSet.length} correct (${pct}%). ` +
      blanksSet.map((e) => `${esc(e.name)} = ${blanksLetters[e.name]}`).join(' · '), pct === 100);
  }

  // ---------- call-taking address drill ----------
  let addressTarget = null, addressCorrect = 0, addressTotal = 0;
  function nextAddressQuestion() {
    addressTarget = sample(GEO, 1)[0];
    $('ct-address-q').innerHTML =
      `<strong>Address:</strong> ${esc(addressTarget.intersection)}<br>` +
      `Which neighbourhood / town / landmark area is this in?`;
    const box = $('ct-address-options');
    box.innerHTML = '';
    const options = shuffle([addressTarget, ...sample(GEO.filter((e) => e !== addressTarget), 3)]);
    options.forEach((opt) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'secondary'; b.textContent = opt.name;
      b.onclick = () => {
        addressTotal++;
        const right = opt === addressTarget;
        if (right) addressCorrect++;
        $('ct-address-score').textContent = `Address drill: ${addressCorrect} / ${addressTotal} correct`;
        $('ct-address-feedback').innerHTML = right
          ? `<span class="good">Correct.</span> ${esc(addressTarget.intersection)} is in <strong>${esc(addressTarget.name)}</strong>.`
          : `<span class="bad">Not quite.</span> ${esc(addressTarget.intersection)} is in <strong>${esc(addressTarget.name)}</strong>, not ${esc(opt.name)}.`;
        $('ct-address-feedback').className = right ? 'good' : 'bad';
        nextAddressQuestion();
      };
      box.appendChild(b);
    });
  }

  // ---------- functional CALLTAKER pane ----------
  let ctNumber = 1001; // local training incident numbers only
  function submitCalltaker(event) {
    event.preventDefault();
    const address = $('ctk-address').value.trim();
    const complaint = $('ctk-complaint').value.trim();
    if (!address || !complaint) {
      $('ctk-feedback').textContent = 'Address and chief complaint are both required before an incident can be created.';
      return;
    }
    const id = `CT-${ctNumber++}`;
    const priority = $('ctk-priority').value;
    const item = document.createElement('li');
    item.innerHTML = `<strong>${id}</strong> — ${esc(address)} · ${esc(complaint)} · <span class="pill">${esc(priority)}</span>` +
      ( $('ctk-callback').value.trim() ? ` · callback ${esc($('ctk-callback').value.trim())}` : '');
    $('ctk-list').appendChild(item);
    logLine($('ctk-log'), `${id} created: ${address} — ${complaint} (${priority}). Caller verified, address read back.`);
    $('ctk-feedback').textContent = `${id} created and added to the list below. This is training data only — nothing was sent to a live CAD.`;
    event.target.reset();
  }

  // ---------- wire it up ----------
  document.addEventListener('DOMContentLoaded', () => {
    map = createMap('ct-map', [[45.20, -76.05], [45.55, -75.30]]);
    if (map) {
      map.on('click', (e) => {
        if (answered) return;
        userGuess = e.latlng;
        if (guessMarker) map.removeLayer(guessMarker);
        guessMarker = L.marker([e.latlng.lat, e.latlng.lng]).addTo(map)
          .bindPopup('Your guess').openPopup();
      });
    }
    $('ct-start').onclick = startRound;
    $('ct-next').onclick = nextQuestion;
    $('ct-confirm').onclick = confirmAnswer;
    $('ct-hint').onclick = revealHint;
    $('ct-mode').onchange = startRound;
    $('ct-category').onchange = startRound;
    $('ctk-form').addEventListener('submit', submitCalltaker);
    nextAddressQuestion();
    startRound();
  });
})();
