// OCACC Training Tool — training data
//
// Geography lives in data/geo-data.js (70 entries). This file holds the
// simulated CAD datasets, radio talkgroups, unit lifecycle and PowerLine
// commands. Incident #540 / #357 and units 4110, 4127, 4145, 4243 are the
// verified Incident CAD set; Regional and Alpha incidents are training
// scenarios built on verified geo-data intersections (Rockland, Casselman,
// Cornwall, Kanata, Barrhaven, Orléans). All of it is training data —
// nothing here is a live feed.

window.OCACC_SAMPLE = {

  // Unit lifecycle
  lifecycle: ['AVA', 'NTF', 'ENR', 'STG', 'ARR', 'PTC', 'DPT', 'ARD', 'TOC', 'AVA'],

  // PowerLine commands the trainer accepts
  powerlineCommands: ['ENR', 'NTF', 'DPT', 'COM', 'COS', 'RE', 'CAN', 'OD', 'RSW', 'EMOV', 'OTF', 'FRT', 'ADDC'],

  // 10-2000 radio talkgroups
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

  // Map views — each region fitted to its own bounds.
  mapViews: {
    ottawa: [[45.20, -76.05], [45.55, -75.30]],
    regional: [[44.95, -75.65], [45.65, -74.55]],
    alpha: [[45.20, -76.05], [45.55, -75.30]]
  },

  // Priorities, highest to lowest: Purple > Red > Orange > Yellow > Green.
  // MPDS (Medical Priority Dispatch System) colour priorities, in use at
  // OCACC since April 10, 2024, replacing the old Code 1–4 language.
  // Descriptors are the Ontario MPDS definitions (ontario.ca, Ambulance
  // Call Report codes). Used by the Alpha simulated CAD and Dispatch Sim:
  // random incidents get a random priority, pending lists sort
  // highest-first, map markers are coloured by priority, so the
  // dispatcher triages and reassigns by priority.
  priorities: [
    { name: 'Purple', rank: 0, colour: '#7b2fbe', text: '#fff', desc: 'Emergent and immediate life-threatening conditions.' },
    { name: 'Red', rank: 1, colour: '#b3261e', text: '#fff', desc: 'Emergent and potentially life-threatening conditions.' },
    { name: 'Orange', rank: 2, colour: '#d35400', text: '#fff', desc: 'Urgent and potentially serious, immediate threat to life unlikely.' },
    { name: 'Yellow', rank: 3, colour: '#f1c40f', text: '#111', desc: 'Non-urgent, not serious, immediate threat to life very unlikely.' },
    { name: 'Green', rank: 4, colour: '#1e8449', text: '#fff', desc: 'Non-urgent, not serious, immediate threat to life very unlikely — may be deferred without being detrimental to patient outcome.' }
  ],

  // Complaints for random Alpha incidents (plain language, training data).
  randomComplaints: [
    'Chest pain', 'Breathing difficulty', 'Motor vehicle collision',
    'Unconscious', 'Seizure', 'Fall', 'Abdominal pain', 'Sick person',
    'Overdose', 'Stroke symptoms', 'Back pain', 'Laceration',
    'Diabetic problem', 'Allergic reaction', 'Head injury'
  ],
  cad: {
    incident: {
      label: 'Incident',
      units: [
        { id: 'PTU-4110', status: 'AVA', location: 'Ottawa HQ', crew: '2' },
        { id: 'ATU-4127', status: 'AVA', location: 'Ottawa HQ', crew: '2' },
        { id: 'PTU-4145', status: 'NTF', location: 'Bank St & Somerset St W', crew: '2', incident: '540' },
        { id: 'ATU-4243', status: 'ENR', location: 'Carling Ave & Parkdale Ave', crew: '2', incident: '540' }
      ],
      incidents: [
        { id: '540', address: '164 Glamorgan Dr', code: '19004 Heart Problem', priority: 'Red', plan: 'CU-2C(FD)-5/20', status: 'Pending' },
        { id: '357', address: '2 Paul Metivier', code: '13A01 Diabetic Problem', priority: 'Green', plan: '—', status: 'Pending' },
        { id: '541', address: 'Bank St & Somerset St W, Centretown', code: 'Chest pain', priority: 'Orange', plan: '—', status: 'Pending' }
      ]
    },
    regional: {
      label: 'Regional (SDG & Prescott-Russell)',
      units: [
        { id: 'PTU-4172', status: 'AVA', location: 'SDCOR', crew: '2' },
        { id: 'ATU-4178', status: 'AVA', location: 'PRROC', crew: '2' }
      ],
      incidents: [
        { id: '601', address: 'County Rd 17 & Laurier St, Rockland', code: 'Breathing difficulty', priority: 'Red', plan: '—', status: 'Pending' },
        { id: '602', address: 'County Rd 7 & Highway 417, Casselman', code: 'Fall', priority: 'Green', plan: '—', status: 'Pending' },
        { id: '603', address: 'Brookdale Ave & Vincent Massey Dr, Cornwall', code: 'Abdominal pain', priority: 'Orange', plan: '—', status: 'Pending' }
      ]
    },
    alpha: {
      label: 'Alpha (Ottawa wards)',
      units: [
        { id: 'PTU-4115', status: 'AVA', location: 'Kanata — Terry Fox Dr & Hazeldean Rd', crew: '2' },
        { id: 'ATU-4120', status: 'AVA', location: 'Barrhaven — Strandherd Dr & Greenbank Rd', crew: '2' },
        { id: 'PTU-4125', status: 'AVA', location: 'Orléans — Innes Rd & Place d’Orléans Dr', crew: '2' }
      ],
      incidents: [
        { id: '701', address: 'Terry Fox Dr & Hazeldean Rd, Kanata', code: 'Motor vehicle collision', priority: 'Red', plan: '—', status: 'Pending' },
        { id: '702', address: 'Strandherd Dr & Greenbank Rd, Barrhaven', code: 'Sick person', priority: 'Green', plan: '—', status: 'Pending' },
        { id: '703', address: 'Innes Rd & Place d’Orléans Dr, Orléans', code: 'Chest pain', priority: 'Orange', plan: '—', status: 'Pending' }
      ]
    }
  },

  // Bases / deployment — sector structure. Map markers are the verified
  // geo-data places for the region (rural towns for Regional,
  // neighbourhoods for Alpha).
  bases: {
    regional: { count: 22, sectors: ['Sector 1', 'Sector 2', 'Sector 3', 'Sector 4', 'SDG (Dundas / Stormont / Glengarry)'] },
    alpha: { count: 57, sectors: ['West', 'West Central', 'North', 'South', 'East Central', 'East'] }
  }
};
