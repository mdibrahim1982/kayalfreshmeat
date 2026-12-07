// Delivery zones and their streets (from "Kaayal Zones.txt"). Edit here to add or rename a street.
export const ZONES = [
  { id: "Zone 1", streets: [
    "Sivankovil street", "Kaatuthaika street", "Bakar Aalim colony", "Akbarsha Nagar", "Marutuvar street",
    "Pudukadai street", "Thaika street", "Moghudoom street", "Eb office street", "Melapalli street",
    "L.F Road", "BSNL Exchange",
  ] },
  { id: "Zone 2", streets: [
    "Muhydeen street", "Cross / Kurukku street", "Aarampalli street", "Sudukkai street (up to Jalalliyah)",
    "Seppukodanjaan street", "Kutukkal street", "Mahalara nagar", "Jailaani palli", "Komaan middle street",
    "Nainar street", "Keelanainar street",
  ] },
  { id: "Zone 3", streets: [
    "Haaji appa taikka street", "Customs road", "Deevu street", "Beach road", "Solukaar street",
    "Kochiyaar street", "Sulaimaan nagar", "Mangalavaadi", "Maricarpalli street", "Appapalli street",
    "K.M.T", "Qaydae Millath nagar", "K.T.M street",
  ] },
];

// For an address that is not on any list: it is kept in the plan under "Unassigned" so it is never lost
export const OTHER_STREET = "Other (not in list)";
export const UNASSIGNED = "Unassigned";
export const ZONE_ORDER = [...ZONES.map(z => z.id), UNASSIGNED];

export const zoneOfStreet = street => {
  const z = ZONES.find(zn => zn.streets.includes(street));
  return z ? z.id : UNASSIGNED;
};
