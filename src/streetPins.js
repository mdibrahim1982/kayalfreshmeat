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
