// Delivery zones and their streets (from "Kaayal Zones.txt"). Edit here to add or rename a street.
export const ZONES = [
  { id: "Zone 1", streets: [
    "Sivankovil street", "Kaatuthaika street", "Bakar Aalim colony", "Akbarsha Nagar", "GH road", "Marutuvar street",
    "Pudukadai street", "Thaika street", "Moghudoom street", "Eb office street", "Melapalli street",
    "L.F Road", "BSNL Exchange",
  ] },
  { id: "Zone 2", streets: [
    "Muhydeen street", "Cross street", "Aarampalli street", "Saduckai street",
    "Seppukodanjaan street", "Kutukkal street", "Panchayat Road", "Sethu Raja Street", "Mahalara nagar", "Jailaani palli", "Komaan middle street",
    "Nainar street", "Keelanainar street",
  ] },
  { id: "Zone 3", streets: [
    "Haaji appa taikka street", "Customs road", "Sithan street", "Deevu street", "Thengai pandaga salai", "karpudayar palli", "Beach road", "Solukaar street",
    "Kochiyaar street", "Sulaimaan nagar", "Mangalavaadi", "Maricarpalli street", "Appapalli street", "Sinna Nesavu street", 
    "K.M.T", "Qaydae Millath nagar", "Thaikapuram", "K.T.M street","Veerapandiyanpatnam",
  ] },
];

// For an address that is not on any list: it is kept in the plan under "Unassigned" so it is never lost
export const OTHER_STREET = "Other (not in list)";
export const UNASSIGNED = "Unassigned";
// Orders the customer collects from home form their own category, whatever their street / zone
export const HOME_PICKUP = "Home Pickup";
export const ZONE_ORDER = [HOME_PICKUP, ...ZONES.map(z => z.id), UNASSIGNED]; // Home Pickup is listed first

export const zoneOfStreet = street => {
  const z = ZONES.find(zn => zn.streets.includes(street));
  return z ? z.id : UNASSIGNED;
};

// Position of a street inside its zone's list (Sivankovil street = 0, Kaatuthaika street = 1, ...).
// Streets that are not in any list ("Other") get a big number so they are listed last.
export const streetRank = street => {
  for (const z of ZONES) { const i = z.streets.indexOf(street); if (i >= 0) return i; }
  return 1e9;
};

// Flat list for the street autocomplete, in the same order as the zone lists above
export const STREET_OPTIONS = ZONES.flatMap(z => z.streets.map(street => ({ street, zone: z.id })));

// Other spellings customers use when typing an address (English letters, lower case; spaces / dots are ignored).
// Used to find the street inside an order's address. Add more here when you see an address that was not recognised.
export const STREET_ALIASES = {
  "Sivankovil street": ["sivankoil", "sivankovil", "சிவன்கோவில்", "சிவன்கோயில்"],
  "Kaatuthaika street": ["kaatuthaika", "kattuthaika", "kaatuthaikka", "kattuthaikka"],
  "Bakar Aalim colony": ["bakaraalim", "bakaralim", "bakar alim"],
  "Akbarsha Nagar": ["akbarsha", "akbarshah", "akbarsa"],
  "Marutuvar street": ["marutuvar", "maruthuvar", "maruthuvarstreet"],
  "Pudukadai street": ["pudukadai", "pudukkadai", "pudukkadaistreet"],
  "Thaika street": ["thaika", "thaikka", "taika", "taikka"],
  "Moghudoom street": ["moghudoom", "mogudoom", "mohudoom", "mogdoom", "makhdoom", "makdoom", "மக்தூம்", "மகுதூம்"],
  "Eb office street": ["eboffice", "ebstreet", "ebofficestreet", "இபிஆபீஸ்", "ஈபிஆபீஸ்", "இபிஆபிஸ்", "மின்வாரியஅலுவலகம்"],
  "Melapalli street": ["melapalli", "melapalli", "melapally", "melepalli"],
  "L.F Road": ["lfroad", "lfrd", "எல்எஃப்", "எல்எப்"],
  "BSNL Exchange": ["bsnl", "பிஎஸ்என்எல்"],
  "Muhydeen street": ["muhydeen", "muhiyadeen", "muhyideen", "muhiyideen", "mohideen"],
  "Cross / Kurukku street": ["kurukku", "kurukkustreet"],
  "Aarampalli street": ["aarampalli", "arampalli", "aarampally"],
  "Sudukkai street (up to Jalalliyah)": ["sudukkai", "sudukai", "sudukkaistreet"],
  "Seppukodanjaan street": ["seppukodanjaan", "seppukodanjan", "seppukodan"],
  "Kutukkal street": ["kutukkal", "kutukal", "kuttukkal"],
  "Mahalara nagar": ["mahalara", "mahalaranagar", "mahalra"],
  "Jailaani palli": ["jailaani", "jailani", "jylani", "jeylani", "jeilani", "ஜெய்லானி"],
  "Komaan middle street": ["komaan", "komaanmiddle", "koman middle"],
  "Nainar street": ["nainar", "nainarstreet"],
  "Keelanainar street": ["keelanainar", "keelainainar", "keelanainarstreet"],
  "Haaji appa taikka street": ["haajiappa", "hajiappa", "haajiappataikka", "hajiappataika", "hajiyappa", "haajiyappa", "ஹாஜியப்பா"],
  "Customs road": ["customs", "customsroad", "kastams", "கஸ்டம்ஸ்"],
  "Deevu street": ["deevu", "dheevu", "deevustreet"],
  "Beach road": ["beachroad", "beachrd", "beechroad", "peachroad", "பீச்ரோடு", "பீச்சாலை", "கடற்கரைசாலை"],
  "Solukaar street": ["solukaar", "solukar", "solugar"],
  "Kochiyaar street": ["kochiyaar", "kochiyar", "kochiar"],
  "Sulaimaan nagar": ["sulaimaan", "sulaiman", "sulaimannagar"],
  "Mangalavaadi": ["mangalavaadi", "mangalavadi", "mangalavaadhi"],
  "Maricarpalli street": ["maricarpalli", "maricarpally", "marikarpalli"],
  "Appapalli street": ["appapalli", "appapally"],
  "K.M.T": ["kmt", "கேஎம்டி"],
  "Qaydae Millath nagar": ["qaydae", "qaidemillath", "qaydemillath", "kaidemillath", "millath"],
  "K.T.M street": ["ktm", "ktmstreet", "கேடிஎம்"],
  "Thengai pandaga salai": ["thengaipandagasalai", "thengaipandaga", "thengaipandakasalai", "thengaipandagashalai", "தேங்காய்பண்டகசாலை"],
  "Thaikapuram": ["thaikapuram", "thaikkapuram", "taikapuram", "தைக்காபுரம்"],
};
