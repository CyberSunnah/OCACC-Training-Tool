// OCACC Training Tool — sample / observed data (v1)
//
// HONESTY RULE for this file: every dataset is labelled VERIFIED (seen on
// the colleague's live site at multi-pane-dispatch.emergent.host) or
// SAMPLE — PLACEHOLDER (structure-only data invented for v1 so the panes
// work; replace it when the colleague shares the remaining files).
// Never present a SAMPLE dataset to a trainee as the real one.
//
// Verified facts used here:
//  - Units 4110, 4127, 4145, 4243 and incidents #540 / #357 (Incident CAD)
//  - Unit 4172 (ENP 4172 SDCOR; also 4172 OTHQ in Alpha) and 4178 (FRT 4178)
//  - Hospitals: Montfort (MFT 1661), Ottawa General (OGH 4048),
//    CHEO Children's (1657)
//  - Talkgroups listed on the 10-2000 radio page
//  - PowerLine commands: ENR, NTF, DPT, COM, COS, RE, CAN, OD, RSW, EMOV,
//    OTF, FRT, ADDC
//  - Unit lifecycle: AVA -> NTF -> ENR -> STG -> ARR -> PTC -> DPT -> ARD
//    -> TOC -> AVA
//  - The colleague's geography quiz had 125 locations; those 125 are NOT
//    in this repo (no files shared) — do not quote that count as ours.
//    Our verified geography is the 70 entries in data/geo-data.js.

window.OCACC_SAMPLE = {

  // --- Unit lifecycle (verified from the colleague's Stages panel) ---
  lifecycle: ['AVA', 'NTF', 'ENR', 'STG', 'ARR', 'PTC', 'DPT', 'ARD', 'TOC', 'AVA'],

  // --- PowerLine commands the trainer accepts (verified) ---
  powerlineCommands: ['ENR', 'NTF', 'DPT', 'COM', 'COS', 'RE', 'CAN', 'OD', 'RSW', 'EMOV', 'OTF', 'FRT', 'ADDC'],

  // --- 10-2000 radio talkgroups (verified, as listed on the live site) ---
  talkgroups: [
    'AH-OTTALPHA', 'AH-OTTTAC5', '2PCSAF', '2PCAMB', 'AH-OTT-PTAC Elgin',
    'AH-CAR-PCOM Carlisle', 'AH-MAR-PCOM Marathon', 'AH-WIN-PCOM Winchester',
    'AH-ALF-PCOM Alfred', 'AH-LSA-PCOM Long Sault', 'AH-VHF AIR-01',
    'AH-UHF AIR-01', 'AH-MOHZN-2', 'AH-MEDIC-1', 'AH-MEDIC-2', 'AH-MEDIC-3',
    'AH-OTT-VHF paging (Barrhaven, Metcalfe, etc.)', 'AH-OTT-MSAT',
    'AH-OTTBRAVO', 'AH-OTTCACC', 'AH-OTT-BUFM 1-7', 'AH-OTTCHARLIE',
    'MFT 1661 Montfort', 'OGH 4048 Ottawa General', "CHEO 1657 Children's",
    'AH-OTTDELTA', 'AH-OTTTAC8', 'Private Call'
  ],

  hospitals: [
    { code: 'MFT 1661', name: 'Montfort' },
    { code: 'OGH 4048', name: 'Ottawa General' },
    { code: 'CHEO 1657', name: "CHEO Children's" }
  ],

  // --- Map views. Each region gets its OWN fitted bounds (this fixes the
  // colleague bug where Alpha loaded zoomed out to Kingston/Watertown). ---
  mapViews: {
    ottawa: [[45.20, -76.05], [45.55, -75.30]],          // Ottawa + rural west/east
    regional: [[44.95, -75.65], [45.65, -74.55]],       // SDG + Prescott-Russell
    alpha: [[45.20, -76.05], [45.55, -75.30]]           // Ottawa wards (same city, own dataset)
  },

  // --- Simulated CAD datasets. Each area has its OWN units/incidents.
  // Incident = VERIFIED (observed live). Regional / Alpha = SAMPLE —
  // PLACEHOLDER incidents built on real geo-data place names, to be
  // replaced when the colleague shares the remaining files. ---
  cad: {
    incident: {
      label: 'Incident',
      source: 'VERIFIED — observed on the colleague site (/cad/incident)',
      units: [
        { id: '4110', status: 'AVA', location: 'Ottawa HQ', crew: '2' },
        { id: '4127', status: 'AVA', location: 'Ottawa HQ', crew: '2' },
        { id: '4145', status: 'NTF', location: 'Bank St & Somerset St W', crew: '2', incident: '540' },
        { id: '4243', status: 'ENR', location: 'Carling Ave & Parkdale Ave', crew: '2', incident: '540' }
      ],
      incidents: [
        { id: '540', address: '164 Glamorgan Dr', code: '19004 Heart Problem', priority: 'OTB', plan: 'CU-2C(FD)-5/20', status: 'Pending' },
        { id: '357', address: '2 Paul Metivier', code: '13A01 Diabetic Problem', priority: 'Low Acuity', plan: '—', status: 'Pending' },
        { id: '541', address: 'Bank St & Somerset St W, Centretown', code: 'SAMPLE — chest pain (placeholder)', priority: 'OTB', plan: '—', status: 'Pending' }
      ]
    },
    regional: {
      label: 'Regional (SDG & Prescott-Russell)',
      source: 'SAMPLE — PLACEHOLDER. Units 4172/4178 are verified examples; incidents are structure-only, built on real geo-data towns.',
      units: [
        { id: '4172', status: 'AVA', location: 'SDCOR (Cornwall area post)', crew: '2' },
        { id: '4178', status: 'AVA', location: 'PRROC (Rockland area post)', crew: '2' }
      ],
      incidents: [
        { id: '601', address: 'County Rd 17 & Laurier St, Rockland', code: 'SAMPLE — breathing difficulty (placeholder)', priority: 'OTB', plan: '—', status: 'Pending' },
        { id: '602', address: 'County Rd 7 & Highway 417, Casselman', code: 'SAMPLE — fall, low acuity (placeholder)', priority: 'Low Acuity', plan: '—', status: 'Pending' },
        { id: '603', address: 'Brookdale Ave & Vincent Massey Dr, Cornwall', code: 'SAMPLE — abdominal pain (placeholder)', priority: 'OTB', plan: '—', status: 'Pending' }
      ]
    },
    alpha: {
      label: 'Alpha (Ottawa wards)',
      source: 'SAMPLE — PLACEHOLDER. Structure-only incidents built on real geo-data neighbourhoods; replace when colleague files arrive.',
      units: [
        { id: 'A-4115', status: 'AVA', location: 'Kanata — Terry Fox Dr & Hazeldean Rd', crew: '2' },
        { id: 'A-4120', status: 'AVA', location: 'Barrhaven — Strandherd Dr & Greenbank Rd', crew: '2' },
        { id: 'A-4125', status: 'AVA', location: 'Orléans — Innes Rd & Place d’Orléans Dr', crew: '2' }
      ],
      incidents: [
        { id: '701', address: 'Terry Fox Dr & Hazeldean Rd, Kanata', code: 'SAMPLE — motor vehicle collision (placeholder)', priority: 'OTB', plan: '—', status: 'Pending' },
        { id: '702', address: 'Strandherd Dr & Greenbank Rd, Barrhaven', code: 'SAMPLE — sick person, low acuity (placeholder)', priority: 'Low Acuity', plan: '—', status: 'Pending' },
        { id: '703', address: 'Innes Rd & Place d’Orléans Dr, Orléans', code: 'SAMPLE — chest pain (placeholder)', priority: 'OTB', plan: '—', status: 'Pending' }
      ]
    }
  },

  // --- Bases / deployment (verified structure, coordinates NOT verified) ---
  // Regional: 22 ambulance bases, sectors 1-4 (Prescott-Russell) + SDG.
  // Alpha: 57 markers, 6 Ottawa sectors (West, West Central, North, South,
  // East Central, East). The base coordinates were not shared, so v1 lists
  // the sectors and uses verified geo-data towns/neighbourhoods as markers
  // instead of inventing 22 / 57 base locations.
  bases: {
    regional: { count: 22, sectors: ['Sector 1', 'Sector 2', 'Sector 3', 'Sector 4', 'SDG (Dundas / Stormont / Glengarry)'], note: '22 base coordinates: TO-BE-IMPORTED — not in the shared files.' },
    alpha: { count: 57, sectors: ['West', 'West Central', 'North', 'South', 'East Central', 'East'], note: '57 base coordinates: TO-BE-IMPORTED — not in the shared files.' }
  }
};
