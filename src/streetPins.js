// Where each street is on the municipality map (src/assets/kayal-map.jpg, 2296 x 1623 px).
// Only streets that are named on that map can be pinned. To add one: open the map, note the pixel position
// of the street name (x from the left, y from the top) and add a line here (the name must match zones.js).
export const MAP_SIZE = { w: 2296, h: 1623 };
export const STREET_PINS = {
  "Pudukadai street": { x: 1195, y: 735, short: "Pudukadai" },
  "Moghudoom street": { x: 1178, y: 812, short: "Moghudoom" },
  "BSNL Exchange": { x: 830, y: 893, short: "BSNL" },
  "Sethu Raja Street": { x: 1365, y: 408, short: "Sethu Raja" },
  "Komaan middle street": { x: 1570, y: 325, short: "Komaan Mid" },
  "Saduckai street": { x: 1388, y: 695, short: "Saduckai" },
  "Nainar street": { x: 1452, y: 648, short: "Nainar" },
  "Keelanainar street": { x: 1595, y: 640, short: "Keela Nainar" },
  "Haaji appa taikka street": { x: 1172, y: 915, short: "Haji Appa" },
  "K.T.M street": { x: 1252, y: 1035, short: "K.T.M" },
  "Beach road": { x: 1410, y: 1120, short: "Beach Rd" },
  "Solukaar street": { x: 1478, y: 1155, short: "Solukaar" },
  "Sinna Nesavu street": { x: 1112, y: 1290, short: "Sinna Nesavu" },
  "Qaydae Millath nagar": { x: 935, y: 1312, short: "Millath Nagar" },
};
export const ZONE_COLORS = { "Zone 1": "#e11d48", "Zone 2": "#6d28d9", "Zone 3": "#0f766e" };

// Short codes shown on the map buttons (tap a button to see the full street name). Edit here to change a code.
export const STREET_CODES = {
  "Sivankovil street": "SK", "Kaatuthaika street": "KT", "Bakar Aalim colony": "BAC", "Akbarsha Nagar": "AN", "GH road": "GH", "Marutuvar street": "MR",
  "Pudukadai street": "PK", "Thaika street": "TK", "Moghudoom street": "MG", "Eb office street": "EB", "Melapalli street": "MP", "L.F Road": "LF", "BSNL Exchange": "BSNL",
  "Muhydeen street": "MH", "Cross street": "CS", "Aarampalli street": "AP", "Saduckai street": "SDU", "Seppukodanjaan street": "SP", "Kutukkal street": "KK",
  "Panchayat Road": "PR", "Sethu Raja Street": "SR", "Mahalara nagar": "MN", "Jailaani palli": "JP", "Komaan middle street": "KM", "Nainar street": "NN", "Keelanainar street": "KN",
  "Haaji appa taikka street": "HA", "Customs road": "CR", "Deevu street": "DV", "karpudayar palli": "KPD", "Beach road": "BR", "Solukaar street": "SL",
  "Kochiyaar street": "KY", "Sulaimaan nagar": "SN", "Mangalavaadi": "MV", "Maricarpalli street": "MC", "Appapalli street": "APP", "Sinna Nesavu street": "SNV",
  "K.M.T": "KMT", "Qaydae Millath nagar": "QM", "K.T.M street": "KTM",
};
export const shortOf = street => STREET_CODES[street] || (STREET_PINS[street] && STREET_PINS[street].short) || String(street).replace(/ (street|road|nagar|palli)$/i, "").slice(0, 4).toUpperCase();
