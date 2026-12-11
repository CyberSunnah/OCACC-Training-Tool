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

  // Simulated CAD datasets — each area has its own units and incidents.
  // Units are PTU (BLS) or ATU (ALS); PowerLine accepts just the numbers,
  // e.g. "ENR 4115" for PTU-4115.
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
        { id: '540', address: '164 Glamorgan Dr', code: '19004 Heart Problem', priority: 'OTB', plan: 'CU-2C(FD)-5/20', status: 'Pending' },
        { id: '357', address: '2 Paul Metivier', code: '13A01 Diabetic Problem', priority: 'Low Acuity', plan: '—', status: 'Pending' },
        { id: '541', address: 'Bank St & Somerset St W, Centretown', code: 'Chest pain', priority: 'OTB', plan: '—', status: 'Pending' }
      ]
    },
    regional: {
      label: 'Regional (SDG & Prescott-Russell)',
      units: [
        { id: 'PTU-4172', status: 'AVA', location: 'SDCOR', crew: '2' },
        { id: 'ATU-4178', status: 'AVA', location: 'PRROC', crew: '2' }
      ],
      incidents: [
        { id: '601', address: 'County Rd 17 & Laurier St, Rockland', code: 'Breathing difficulty', priority: 'OTB', plan: '—', status: 'Pending' },
        { id: '602', address: 'County Rd 7 & Highway 417, Casselman', code: 'Fall', priority: 'Low Acuity', plan: '—', status: 'Pending' },
        { id: '603', address: 'Brookdale Ave & Vincent Massey Dr, Cornwall', code: 'Abdominal pain', priority: 'OTB', plan: '—', status: 'Pending' }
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
        { id: '701', address: 'Terry Fox Dr & Hazeldean Rd, Kanata', code: 'Motor vehicle collision', priority: 'OTB', plan: '—', status: 'Pending' },
        { id: '702', address: 'Strandherd Dr & Greenbank Rd, Barrhaven', code: 'Sick person', priority: 'Low Acuity', plan: '—', status: 'Pending' },
        { id: '703', address: 'Innes Rd & Place d’Orléans Dr, Orléans', code: 'Chest pain', priority: 'OTB', plan: '—', status: 'Pending' }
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
