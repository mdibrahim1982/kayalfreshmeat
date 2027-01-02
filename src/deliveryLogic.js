// Pure helpers for the delivery planner (no React) - easy to test
import { ZONE_ORDER, zoneOfStreet, streetRank, UNASSIGNED, HOME_PICKUP, STREET_ALIASES, STREET_OPTIONS } from "./zones.js";

// Same price rules as the website: q250 = special price for exactly 250 gm
export const amountFor = (line, q) => (line.q250 && q === 0.25 ? line.q250 : Math.round(+(line.price * q).toFixed(4)));

// Same stepping rules as the website's + / - buttons (min = first step, step = increment)
export const stepOf = line => line.step || (line.kind === "kg" ? 0.25 : 1);
// Lines with q350 (beef, boneless, minced) also offer 350 gm: 250 gm -> 350 gm -> 500 gm, then the normal steps.
const SMALL_STOPS = [0.25, 0.35, 0.5];
export const incQty = (line, q) => {
  if (line.q350 && q < 0.5 - 1e-9) return SMALL_STOPS.find(s => s > q + 1e-9);
  return q === 0 && line.min ? line.min : +(q + stepOf(line)).toFixed(2);
};
export const decQty = (line, q) => {
  if (line.q350 && q > 0 && q <= 0.5 + 1e-9) return [...SMALL_STOPS].reverse().find(s => s < q - 1e-9) || 0;
  const n = +(q - stepOf(line)).toFixed(2); return n < (line.min || 0) ? 0 : Math.max(0, n);
};

// Packing of a kg item (e.g. 1 kg as 2 x half-kg, 4 x quarter-kg, or 0.75 kg as half + quarter). pack = 0.5 / 0.25; anything else = no split.
export const PACKS = [{ v: 0.5, label: "½ kg" }, { v: 0.25, label: "¼ kg" }];
// Packets of size 0.5 / 0.25 that add up to q (0.75 = ½ + ¼, 1 = 2 × ½, 1.25 = 2 × ½ + ¼). Needs at least 2 packets.
export function packParts(q, size) {
  if (size !== 0.5 && size !== 0.25) return null;
  const n = Math.floor(q / size + 1e-6), rem = +(q - n * size).toFixed(3);
  if (Math.abs(rem * 4 - Math.round(rem * 4)) > 1e-6) return null;      // must be built from quarters
  const quarter = Math.round(rem * 4);                                   // one leftover quarter (only possible with half-kg packs)
  if (n + quarter < 2) return null;
  return { n, size, quarter };
}
export const packOk = (q, size) => !!packParts(q, size);
export const packShort = (q, size) => {
  const p = packParts(q, size); if (!p) return "";
  const g = size === 0.5 ? "½" : "¼";
  return (p.n ? `${p.n} × ${g}` : "") + (p.quarter ? `${p.n ? " + " : ""}1 × ¼` : "") + " kg";
};
export const packText = (q, size) => packShort(q, size) + " packs";
// "1 kg · 2 × ½ kg packs" -> 0.5   (used when an order is opened for editing)
export const packFromText = t => { const m = String(t || "").match(/·\s*([^·]*packs)/); return m ? (m[1].includes("½") ? 0.5 : 0.25) : 0; };

// qty: { lineId: quantity }.  Returns item rows for every line with quantity > 0.
export function buildItems(lines, qty, fmtQty, pack = {}) {
  return lines.filter(l => qty[l.id] > 0).map(l => ({
    id: l.id, name: l.name, quantity: qty[l.id],
    qtyText: fmtQty(l, qty[l.id]) + (l.kind === "kg" && packOk(qty[l.id], pack[l.id]) ? ` · ${packText(qty[l.id], pack[l.id])}` : ""),
    amount: amountFor(l, qty[l.id]),
  }));
}
export const sumItems = items => items.reduce((s, i) => s + i.amount, 0);

// Suggested answer for "delivery charge applicable?" (the admin can always change it)
export const chargeSuggested = (subtotal, freeFrom) => subtotal > 0 && subtotal < freeFrom;

export const MOBILE_OK = /^[6-9]\d{9}$/;
export function validateEntry(f, items) {
  const e = {};
  if (!f.name.trim()) e.name = "Customer name is required.";
  if (!MOBILE_OK.test(f.mobile.trim())) e.mobile = "Enter a valid 10-digit mobile number.";
  if (!f.address.trim()) e.address = "Address is required.";
  if (!f.street && f.pickup !== "yes") e.street = "Select a street from the list (or choose the \"not in the list\" option)."; // not needed for a home pickup
  if (!items.length) e.items = "Add at least one item.";
  return e;
}

// When an order was placed, as a number (Infinity = unknown, sorts last). Understands the sheet's "2026-12-02 10:15:00" (IST),
// day-first dates typed or formatted by Sheets ("02/12/2026 10:15:00", "2-12-2026 10:15 PM") and ISO times with a Z / offset.
export function createdMs(t) {
  const s = String(t || "").trim();
  if (!s) return Infinity;
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(s) && /\d{4}-\d{2}-\d{2}T/.test(s)) { const ms = Date.parse(s); return Number.isNaN(ms) ? Infinity : ms + 19800000; } // UTC -> IST wall clock
  let y, mo, d, h = 0, mi = 0, se = 0, m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; h = +(m[4] || 0); mi = +(m[5] || 0); se = +(m[6] || 0); }
  else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?)?/))) {
    d = +m[1]; mo = +m[2]; y = +m[3]; h = +(m[4] || 0); mi = +(m[5] || 0); se = +(m[6] || 0);
    if (m[7]) h = (h % 12) + (/p/i.test(m[7]) ? 12 : 0);
  }
  if (y) return Date.UTC(y, mo - 1, d, h, mi, se);
  const ms = Date.parse(s);
  return Number.isNaN(ms) ? Infinity : ms;
}

// Group entries by zone (Home Pickup first, then Zone 1, Zone 2, Zone 3, Unassigned). Home pickups are grouped together whatever their street.
// Inside a zone the orders follow the ORDER OF THE STREET LIST in zones.js (not A-Z), then customer name:
// e.g. an order from "Sivankovil street" comes before one from "Kaatuthaika street" however they were added.
export function groupByZone(entries) {
  const map = {};
  const zoneOf = en => (en.homePickup || en.zone === HOME_PICKUP ? HOME_PICKUP : en.zone || zoneOfStreet(en.street));
  entries.forEach(en => { (map[zoneOf(en)] = map[zoneOf(en)] || []).push(en); });
  const cmp = (a, b) => (streetRank(a.street) - streetRank(b.street)) || a.street.localeCompare(b.street) || (createdMs(a.createdAt) - createdMs(b.createdAt) || 0) || a.name.localeCompare(b.name);
  // Home pickups have no street order to follow: whoever ordered first comes first
  const cmpTime = (a, b) => (createdMs(a.createdAt) - createdMs(b.createdAt) || 0) || a.name.localeCompare(b.name);
  return ZONE_ORDER.filter(z => map[z]).map(z => {
    const list = map[z].slice().sort(z === HOME_PICKUP ? cmpTime : cmp);
    return { zone: z, entries: list, count: list.length, total: list.reduce((s, x) => s + x.total, 0), charges: list.reduce((s, x) => s + (x.deliveryCharge || 0), 0) };
  });
}

// Next Sunday as YYYY-MM-DD (local date, like the website's "next delivery date")
export function nextSundayISO(base = new Date()) {
  const d = new Date(base); d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const longDate = iso => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
};

// ---- Autocomplete helpers --------------------------------------------------------------
// Lower-case and drop spaces / punctuation (keeps letters, Tamil vowel signs and digits)
export const norm = s => String(s || "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "");

// Keep the options whose text(s) contain what was typed; ones that START with it come first.
// haystacks(option) -> array of strings to search in (e.g. street + zone name).
export function filterOptions(options, query, haystacks) {
  const q = norm(query);
  if (!q) return options;
  const hits = [];
  options.forEach((o, idx) => {
    let best = -1;
    haystacks(o).forEach(h => {
      const p = norm(h).indexOf(q);
      if (p >= 0 && (best < 0 || (p === 0 ? 0 : 1) < best)) best = p === 0 ? 0 : 1;
    });
    if (best >= 0) hits.push({ o, best, idx });
  });
  return hits.sort((a, b) => a.best - b.best || a.idx - b.idx).map(h => h.o);
}

// ---- Website orders (the "Orders" sheet) --------------------------------------------------
const GENERIC = /(street|road|st|rd)$/;
// All search keys of every street: its own name (without "street" / "road") plus the aliases in zones.js
// ("street" / "road" are dropped from a key unless that would leave fewer than 3 letters, e.g. "lfroad")
const keyOf = t => { const k = norm(t); const s = k.replace(GENERIC, ""); return s.length >= 3 ? s : k; };
const STREET_KEYS = STREET_OPTIONS.map((o, idx) => {
  const keys = new Set([keyOf(o.street), ...(STREET_ALIASES[o.street] || []).map(keyOf)].filter(k => k.length >= 3));
  return { street: o.street, zone: o.zone, idx, keys: [...keys] };
});

// Is `key` inside `hay`, allowing one wrong / missing / extra letter (only for keys of 7+ letters)?
function fuzzyIncludes(hay, key) {
  if (key.length < 7 || GENERIC.test(key)) return false; // short or "...street" keys are too weak for fuzzy matching
  for (let len = key.length - 1; len <= key.length + 1; len++) {
    for (let i = 0; i + len <= hay.length; i++) {
      if (editDistance(hay.slice(i, i + len), key, 1) <= 1) return true;
    }
  }
  return false;
}
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

// ---- Tamil -> English: a simple transliteration plus a "sounds-like" key --------------------------
// Tamil addresses ("சிவன்கோவில் தெரு") are written out in English letters, then both the text and the street names are
// reduced to a rough pronunciation key, so spelling differences (th/t, d/t, k/g, aa/a, oo/u, double letters ...) do not matter.
const TA_CONSONANT = { "க": "k", "ங": "n", "ச": "s", "ஞ": "n", "ட": "t", "ண": "n", "த": "th", "ந": "n", "ப": "p", "ம": "m", "ய": "y", "ர": "r", "ல": "l", "வ": "v", "ழ": "l", "ள": "l", "ற": "r", "ன": "n", "ஜ": "j", "ஷ": "sh", "ஸ": "s", "ஹ": "h", "ஶ": "sh" };
const TA_VOWEL = { "அ": "a", "ஆ": "a", "இ": "i", "ஈ": "i", "உ": "u", "ஊ": "u", "எ": "e", "ஏ": "e", "ஐ": "ai", "ஒ": "o", "ஓ": "o", "ஔ": "au" };
const TA_SIGN = { "ா": "a", "ி": "i", "ீ": "i", "ு": "u", "ூ": "u", "ெ": "e", "ே": "e", "ை": "ai", "ொ": "o", "ோ": "o", "ௌ": "au" };
const TA_PULLI = "்";

// Tamil letters -> English letters (long vowels are written short on purpose: "கோவில்" -> "kovil"); other characters are kept
export function transliterateTamil(text) {
  const s = String(text || "").normalize("NFC");
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i], next = s[i + 1];
    if (TA_CONSONANT[ch] !== undefined) {
      if (next === TA_PULLI) { out += TA_CONSONANT[ch]; i++; }                       // consonant without a vowel
      else if (TA_SIGN[next] !== undefined) { out += TA_CONSONANT[ch] + TA_SIGN[next]; i++; }
      else out += TA_CONSONANT[ch] + "a";                                              // inherent "a"
    } else if (TA_VOWEL[ch] !== undefined) out += TA_VOWEL[ch];
    else if (ch === "ஃ" || ch === TA_PULLI || TA_SIGN[ch] !== undefined) { /* stray sign: ignore */ }
    else out += ch;
  }
  return out;
}

// "sounds-like" key of Tamil and / or English text: letters only, similar sounds merged
export const phon = text => transliterateTamil(String(text || "").toLowerCase())
  .toLowerCase().replace(/[^a-z]/g, "")
  .replace(/zh/g, "l").replace(/th|dh/g, "t").replace(/kh|gh/g, "k").replace(/ph|bh/g, "p").replace(/sh|ch/g, "s")
  .replace(/h/g, "").replace(/x/g, "ks")
  .replace(/[dgqc]/g, m => ({ d: "t", g: "k", q: "k", c: "k" }[m])).replace(/[jz]/g, "s").replace(/[bf]/g, "p").replace(/w/g, "v")
  .replace(/aa+/g, "a").replace(/ee+|ii+/g, "i").replace(/oo+|uu+/g, "u")
  .replace(/(.)\1+/g, "$1");

const stripGeneric = k => { const s = k.replace(GENERIC, ""); return s.length >= 3 ? s : k; };
const PHON_KEYS = STREET_OPTIONS.map((o, idx) => {
  const keys = new Set([o.street, ...(STREET_ALIASES[o.street] || [])].map(n => phon(stripGeneric(norm(n)))).filter(k => k.length >= 4));
  return { street: o.street, zone: o.zone, idx, keys: [...keys] };
});
const HAS_TAMIL = /[\u0B80-\u0BFF]/;

// Street named inside a piece of address text ("12/4 Sivan Kovil St., near mosque" -> "Sivankovil street"), or "".
// The longest matching name wins ("Kaatuthaika street" beats "Thaika street" when both appear inside the text).
export function matchStreet(text) {
  const hay = norm(text);
  if (!hay) return "";
  let best = null;
  const consider = (s, len, exact) => {
    const score = (exact ? 1000 : 0) + len;
    if (!best || score > best.score) best = { street: s.street, score };
  };
  STREET_KEYS.forEach(s => s.keys.forEach(k => { if (hay.includes(k)) consider(s, k.length, true); }));
  if (!best) STREET_KEYS.forEach(s => s.keys.forEach(k => { if (fuzzyIncludes(hay, k)) consider(s, k.length, false); }));
  if (!best) { // Tamil (or oddly spelt) address: compare how it sounds
    const ph = phon(text), minLen = HAS_TAMIL.test(String(text)) ? 4 : 5;
    PHON_KEYS.forEach(s => s.keys.forEach(k => { if (k.length >= minLen && ph.includes(k)) consider(s, k.length, true); }));
    if (!best) PHON_KEYS.forEach(s => s.keys.forEach(k => { if (fuzzyIncludes(ph, k)) consider(s, k.length, false); }));
  }
  return best ? best.street : "";
}

const URL_RE = /https?:\/\/\S+/i;
// The delivery person's map link: the customer's shared location, else a Google Maps link typed into the address / landmark / notes
const MAP_HOSTS = "(?:[\\w-]+\\.)*google\\.[a-z.]+\\/(?:maps|search\\?q=)|maps\\.app\\.goo\\.gl|goo\\.gl\\/maps|maps\\.google\\.[a-z.]+|g\\.page|g\\.co\\/kgs|share\\.google|maps\\.apple\\.com|bing\\.com\\/maps|openstreetmap\\.org|wa\\.me\\/p";
const MAP_RE = new RegExp("(?:https?:\\/\\/)?(?:www\\.)?(?:" + MAP_HOSTS + ")\\S*", "i");
// Plain GPS coordinates typed or copied from a map ("8.5702, 78.1163" or "8.5702,78.1163"), India range only
const COORD_RE = /(?<![\d.])([6-9]|[1-3]\d)\.\d{3,}\s*[,;/ ]\s*(6[89]|[7-9]\d)\.\d{3,}(?![\d.])/;
export const mapLinkOf = (...texts) => {
  for (const t of texts) {
    const m = MAP_RE.exec(String(t || ""));
    if (m) { const u = m[0].replace(/[).,;]+$/, ""); return /^https?:/i.test(u) ? u : "https://" + u.replace(/^www\./i, "www."); }
  }
  for (const t of texts) {
    const c = COORD_RE.exec(String(t || ""));
    if (c) { const nums = c[0].match(/\d+\.\d+/g); return `https://www.google.com/maps/dir/?api=1&destination=${nums[0]},${nums[1]}&travelmode=driving`; }
  }
  return "";
};
export const isUrl = s => URL_RE.test(String(s || ""));
const DEFAULT_AREA = new Set(["காயல்பட்டணம்", "kayalpattinam", "kayalpatnam", "kayalpatinam", "காயல்பட்டினம்"].map(norm));

// "12, Main lane" + landmark "near mosque / https://maps..." + area (only when it is not the default town)
export function composeAddress(o) {
  const parts = [];
  const add = t => { const v = String(t || "").trim(); if (v && !parts.some(p => norm(p).includes(norm(v)))) parts.push(v); };
  add(o.address); add(o.landmark);
  if (o.area && !DEFAULT_AREA.has(norm(o.area))) add(o.area);
  return parts.join(", ");
}

// "பீஃப்: 1 கிலோ 500 கிராம் – ₹675" lines  ->  items + the delivery-charge line
// details = the order's "Item Details" (same order as the text lines): gives each item its numeric quantity and product id
export function parseOrderItems(lines, details) {
  const items = []; let deliveryCharge = 0, di = 0;
  const det = () => (Array.isArray(details) ? details[di++] : undefined) || {};
  (Array.isArray(lines) ? lines : String(lines || "").split("\n")).forEach(raw => {
    const line = String(raw).trim();
    if (!line) return;
    const m = /^(.*?)\s*:\s*(.*?)\s*[–—-]\s*₹\s*([\d,]+)\s*$/.exec(line);
    const charge = /^(டெலிவரி|delivery)/i.test(line) ? /₹\s*([\d,]+)/.exec(line) : null;
    if (charge) deliveryCharge += Number(charge[1].replace(/,/g, ""));
    else if (m) { const d = det(); items.push({ id: "", name: m[1], qtyText: m[2], amount: Number(m[3].replace(/,/g, "")), quantity: Number(d.quantity) || 0, pid: d.id || "" }); }
    else { const d = det(); items.push({ id: "", name: line, qtyText: "", amount: 0, quantity: Number(d.quantity) || 0, pid: d.id || "", text: line }); }
  });
  return { items, deliveryCharge };
}

// Which planner product line (the ids used by the + / - buttons) is this order item? By name, else by product when it has one line.
export const lineForItem = (it, lines) =>
  lines.find(l => norm(l.name) === norm(it.name)) ||
  // older orders carry another size note, e.g. "… – சிறியது (80–110 கிராம்)": compare without the bracketed weight
  lines.find(l => /[(（]/.test(it.name) && norm(l.name.replace(/\(.*?\)/g, "")) === norm(String(it.name).replace(/\(.*?\)/g, ""))) ||
  (it.pid && lines.filter(l => l.pid === it.pid).length === 1 ? lines.find(l => l.pid === it.pid) : null);

// "1 கிலோ 500 கிராம்" -> 1.5, "250 கிராம்" -> 0.25, "2 பீஸ்" -> 2 (only used when the order has no numeric quantity)
export function qtyFromText(text) {
  let total = 0;
  String(text || "").toLowerCase().replace(/(\d+(?:\.\d+)?)\s*([^\d\s,.]+)?/g, (_, n, unit = "") => {
    total += /^(கிராம்|gm|g$|gram)/.test(unit) ? Number(n) / 1000 : Number(n);
  });
  return +total.toFixed(3);
}

// One website order (a row of the Orders sheet) in the same shape as a hand-entered delivery order.
// override = street set by hand; edit = the order as edited in the planner (kept in "Delivery Order Edits")
export function websiteEntry(o, override, edit) {
  const picked = (edit && edit.street) || (override && override.street) || matchStreet(o.address) || matchStreet(o.landmark) || matchStreet(o.area) || "";
  const parsed = parseOrderItems(o.items, o.itemDetails);
  const pickup = edit ? !!edit.homePickup : !!o.homePickup;
  const items = edit ? edit.items : parsed.items;
  const deliveryCharge = edit ? edit.deliveryCharge : parsed.deliveryCharge;
  const total = edit ? edit.total : (o.total || items.reduce((s, i) => s + i.amount, 0) + deliveryCharge);
  return {
    id: "W" + o.orderId, source: "website", orderId: o.orderId, deliveryDate: o.deliveryDate,
    name: edit ? edit.name : o.name, mobile: edit ? edit.mobile : o.mobile, alt: o.alt, address: edit ? edit.address : composeAddress(o), landmark: o.landmark, notes: o.notes,
    street: picked, zone: pickup ? HOME_PICKUP : picked ? zoneOfStreet(picked) : UNASSIGNED, homePickup: pickup, edited: !!edit,
    streetFrom: (edit && edit.street) || (override && override.street) ? "assigned" : picked ? "auto" : "none",
    mapUrl: o.navLink || mapLinkOf(o.address, o.landmark, o.notes, o.area), items, deliveryCharge, total, subtotal: edit ? edit.subtotal : (o.total || 0) - deliveryCharge,
    payment: (edit && edit.payment) || o.payment || "", addOn: (edit && edit.addOn) || "", status: o.status, createdAt: o.createdAt,
  };
}

// ---- Supplier list: total quantity of every item over a set of orders --------------------------------
// Items are matched to the product lines by id / name; anything else (an old product) is added up by name.
export function itemTotals(entries, lines) {
  const map = new Map();
  entries.forEach(en => (en.items || []).forEach(it => {
    const line = (it.id && lines.find(l => l.id === it.id)) || lineForItem(it, lines);
    const qty = it.quantity > 0 ? it.quantity : qtyFromText(it.qtyText);
    const kind = line ? line.kind : /கிலோ|கிராம்|kg|gm/i.test(String(it.qtyText)) ? "kg" : "piece";
    const key = line ? line.id : "name:" + norm(it.name);
    const row = map.get(key) || { key, name: line ? line.name : it.name, line: line || null, kind, quantity: 0, orders: 0 };
    row.quantity = +(row.quantity + qty).toFixed(3); row.orders += 1;
    map.set(key, row);
  }));
  const order = new Map(lines.map((l, i) => [l.id, i]));
  return [...map.values()].filter(r => r.quantity > 0).sort((a, b) => (order.has(a.key) ? order.get(a.key) : 1e6) - (order.has(b.key) ? order.get(b.key) : 1e6) || a.name.localeCompare(b.name));
}

// ---- Leg meat / neck meat asked for in the order notes ("Special instructions") -----------------------------
// Tamil, English and Tanglish spellings. "கால் கிலோ" (quarter kilo) is NOT a leg-meat request, so "கால்" must be followed by கறி / இறைச்சி.
const LEG_RE = /கால்\s*(?:கறி|இறைச்சி|பகுதி|பீஸ்)|\blegs?\b|\bkaa?l+\s*kaa?ri\b|\bleg\s*meat\b/i;
const NECK_RE = /கழுத்து|கழுத்தி|\bneck\b|\bka(?:zh|l)u(?:tth|th|t)u/i;
// How many kg was written next to the cut: "2 kg", "1.5kg", "500 g", "அரை கிலோ", "quarter kg" ... (each amount goes to the nearest cut in the note)
const CUT_RE = { leg: new RegExp("(?:" + LEG_RE.source + ")(?:\\s*(?:meat|pieces?|கறி))?", "gi"), neck: new RegExp("(?:" + NECK_RE.source + ")(?:\\s*(?:meat|pieces?|கறி))?", "gi") };
const QTY_NUM_RE = /(\d+(?:\.\d+)?|\d+\s*\/\s*\d+)\s*(kgs?|kilos?|கிலோ|கிராம்|கிராம|grams?|gms?|g)(?![a-z\u0B80-\u0BFF])/gi;
const QTY_WORD_RE = /(அரை|half|முக்கால்|ஒன்றரை|quarter|கால்|ஒரு|one)\s*(?:kg|kilo|கிலோ)/gi;
const WORD_KG = { "அரை": 0.5, half: 0.5, "முக்கால்": 0.75, "ஒன்றரை": 1.5, quarter: 0.25, "கால்": 0.25, "ஒரு": 1, one: 1 };
function cutKg(note) {
  const amounts = [], spots = { leg: [], neck: [] };
  let m;
  const num = t => (t.includes("/") ? t.split("/").reduce((a, b) => Number(a) / Number(b)) : Number(t));
  QTY_NUM_RE.lastIndex = 0; while ((m = QTY_NUM_RE.exec(note))) { const n = num(m[1].replace(/\s+/g, "")), grams = /^(கிராம்|கிராம|gram|gm|g)/i.test(m[2]); amounts.push({ at: m.index, end: m.index + m[0].length, kg: grams ? n / 1000 : n }); }
  QTY_WORD_RE.lastIndex = 0; while ((m = QTY_WORD_RE.exec(note))) amounts.push({ at: m.index, end: m.index + m[0].length, kg: WORD_KG[m[1].toLowerCase()] });
  Object.keys(CUT_RE).forEach(k => { const re = CUT_RE[k]; re.lastIndex = 0; while ((m = re.exec(note))) { spots[k].push({ start: m.index, end: m.index + m[0].length }); if (m[0].length === 0) re.lastIndex++; } });
  const out = { leg: 0, neck: 0 };
  amounts.forEach(a => {
    let best = null, dist = Infinity;
    Object.keys(spots).forEach(k => spots[k].forEach(p => { const d = p.end <= a.at ? a.at - p.end - 0.5 : Math.max(0, p.start - a.end); if (d < dist) { dist = d; best = k; } }));   // "leg meat 2 kg" (cut first) wins a tie over "2 kg leg meat"
    if (best && a.kg > 0 && a.kg <= 50) out[best] = +(out[best] + a.kg).toFixed(3);
  });
  return out;
}
export function cutOrders(entries) {
  const out = { leg: [], neck: [] };
  (entries || []).forEach(en => {
    // the planner's "Add-on" box and the customer's special instructions first; customers also type such requests in the landmark / address box by mistake
    const note = [en.addOn, en.notes, en.landmark, en.address].map(x => String(x || "").trim()).filter(Boolean).find(x => LEG_RE.test(x) || NECK_RE.test(x));
    if (!note) return;
    const kg = cutKg(note);
    if (LEG_RE.test(note)) out.leg.push({ id: en.id, name: en.name, note, kg: kg.leg });
    if (NECK_RE.test(note)) out.neck.push({ id: en.id, name: en.name, note, kg: kg.neck });
  });
  return out;
}

// ---- "மொத்த கறி": beef + தனி கறி + கொத்துக்கறி shown as ONE row in the items-needed list ----------------
export const CURRY_IDS = ["beef", "thanikari", "kottu"];
export const CURRY_NAME = "மொத்த கறி";
// rows = itemTotals(...). The three curry rows are replaced by one row (at the position of the first of them) that adds them up;
// `parts` keeps the three amounts so they can still be shown under it.
export function groupCurry(rows, entries, lines) {
  const isCurry = r => CURRY_IDS.includes(r.key);
  const mine = rows.filter(isCurry);
  if (!mine.length) return rows;
  const lineOf = id => lines.find(l => l.id === id);
  const orderIds = new Set();
  entries.forEach(en => (en.items || []).forEach(it => {
    const line = (it.id && lines.find(l => l.id === it.id)) || lineForItem(it, lines);
    if (line && CURRY_IDS.includes(line.id)) orderIds.add(en.id);
  }));
  const group = {
    key: "curry-total", name: CURRY_NAME, group: true, line: null, kind: "kg",
    quantity: +mine.reduce((s, r) => s + r.quantity, 0).toFixed(3), orders: orderIds.size,
    parts: CURRY_IDS.map(id => mine.find(r => r.key === id)).filter(Boolean).map(r => ({ key: r.key, name: (lineOf(r.key) || r).name, line: lineOf(r.key) || null, quantity: r.quantity, orders: r.orders, kind: "kg", child: true })),
  };
  const out = []; let placed = false;
  rows.forEach(r => { if (isCurry(r)) { if (!placed) { out.push(group); placed = true; } } else out.push(r); });
  return out;
}

// ---- Packing-box stickers (50 x 50 mm) -------------------------------------------------------------
// One sticker per order: name, the items and the amount. The item text gets the biggest font that fits (tier 0 = largest);
// a long order continues on a second sticker ("1/2", "2/2"). cpl = characters per line, cap = lines that fit.
const STICKER_TIERS = [{ cpl: 17, cap: 3 }, { cpl: 19, cap: 5 }, { cpl: 21, cap: 7 }, { cpl: 23, cap: 9 }];
export function stickerParts(en) {
  const lines = (en.items || []).map(i => `${String(i.name).trim()} ${String(i.qtyText || "").trim()}`.trim());
  const longName = String(en.name || "").length > 17;        // a long name wraps onto 2 lines and uses one line of the space
  const need = (l, t) => Math.max(1, Math.ceil(l.length / STICKER_TIERS[t].cpl));
  const room = t => STICKER_TIERS[t].cap - (longName ? 1 : 0);
  const fits = (ls, t) => ls.reduce((s, l) => s + need(l, t), 0) <= room(t);
  const tierOf = ls => { const t = [0, 1, 2, 3].find(x => fits(ls, x)); return t === undefined ? 3 : t; };
  const parts = [];
  let cur = [], used = 0;
  if (fits(lines, 3)) parts.push(lines);
  else {
    lines.forEach(l => { if (used + need(l, 3) > room(3) && cur.length) { parts.push(cur); cur = []; used = 0; } cur.push(l); used += need(l, 3); });
    if (cur.length) parts.push(cur);
  }
  if (!parts.length) parts.push([]);
  return parts.map((ls, i) => ({
    name: en.name, longName, pickup: !!(en.homePickup || en.zone === HOME_PICKUP), lines: ls, tier: tierOf(ls), amount: en.total,
    pay: en.payment === "COD" ? "COD" : en.payment === "Paid" ? "PAID" : "", part: i + 1, total: parts.length,
  }));
}

// ---- New orders: a website order is "new" when it was placed after the planner was first opened in this browser and has not been viewed yet ----
export const isNewOrder = (en, seen, since) => {
  if (en.source !== "website" || seen[en.orderId]) return false;
  const ms = createdMs(en.createdAt);
  return Number.isFinite(ms) && ms > since;
};

// ---- Payment statuses set by the delivery person + the Cash Flow summary ------------------------------------
export const PAY_STATUSES = ["GPAY-PENDING", "GPAY-PAID", "CASH-PENDING", "CASH-PAID"];
export const PREPAID = "PAID-BEFORE-DELIVERY"; // paid on the website before the delivery (not set by hand)
// status saved by hand wins; otherwise paid-on-website orders are "paid before delivery", every other order is cash pending
export function payStatusOf(en, map) {
  const s = map && map[en.id];
  if (s && PAY_STATUSES.includes(s)) return s;
  return en.payment === "Paid" ? PREPAID : "CASH-PENDING";
}
export const isPaidStatus = s => s === PREPAID || s === "GPAY-PAID" || s === "CASH-PAID";

// Totals over any set of orders: collected so far (incl. paid before delivery) and still to collect
export function cashFlow(entries, map) {
  const rows = [PREPAID, "GPAY-PAID", "CASH-PAID", "GPAY-PENDING", "CASH-PENDING"].map(k => ({ key: k, count: 0, amount: 0 }));
  const by = Object.fromEntries(rows.map(r => [r.key, r]));
  const zones = {}, pending = [];
  entries.forEach(en => {
    const s = payStatusOf(en, map), amt = Number(en.total) || 0;
    by[s].count++; by[s].amount += amt;
    const z = (zones[en.zone] = zones[en.zone] || { zone: en.zone, collected: 0, toCollect: 0, orders: 0 });
    z.orders++;
    if (isPaidStatus(s)) z.collected += amt; else { z.toCollect += amt; pending.push({ en, status: s }); }
  });
  const sum = keys => keys.reduce((t, k) => ({ count: t.count + by[k].count, amount: t.amount + by[k].amount }), { count: 0, amount: 0 });
  return {
    rows, zones: Object.values(zones), pending,
    collected: sum([PREPAID, "GPAY-PAID", "CASH-PAID"]), toCollect: sum(["GPAY-PENDING", "CASH-PENDING"]), all: sum(rows.map(r => r.key)),
  };
}
