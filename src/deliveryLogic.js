// Pure helpers for the delivery planner (no React) - easy to test
import { ZONE_ORDER, zoneOfStreet, streetRank } from "./zones.js";

// Same price rules as the website: q250 = special price for exactly 250 gm
export const amountFor = (line, q) => (line.q250 && q === 0.25 ? line.q250 : Math.round(line.price * q));

// Same stepping rules as the website's + / - buttons (min = first step, step = increment)
export const stepOf = line => line.step || (line.kind === "kg" ? 0.25 : 1);
export const incQty = (line, q) => (q === 0 && line.min ? line.min : +(q + stepOf(line)).toFixed(2));
export const decQty = (line, q) => { const n = +(q - stepOf(line)).toFixed(2); return n < (line.min || 0) ? 0 : Math.max(0, n); };

// qty: { lineId: quantity }.  Returns item rows for every line with quantity > 0.
export function buildItems(lines, qty, fmtQty) {
  return lines.filter(l => qty[l.id] > 0).map(l => ({
    id: l.id, name: l.name, quantity: qty[l.id], qtyText: fmtQty(l, qty[l.id]), amount: amountFor(l, qty[l.id]),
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
  if (!f.street) e.street = "Select a street from the list (or choose the \"not in the list\" option).";
  if (!items.length) e.items = "Add at least one item.";
  return e;
}

// Group entries by zone (Zone 1, Zone 2, Zone 3, Unassigned).
// Inside a zone the orders follow the ORDER OF THE STREET LIST in zones.js (not A-Z), then customer name:
// e.g. an order from "Sivankovil street" comes before one from "Kaatuthaika street" however they were added.
export function groupByZone(entries) {
  const map = {};
  entries.forEach(en => { (map[en.zone || zoneOfStreet(en.street)] = map[en.zone || zoneOfStreet(en.street)] || []).push(en); });
  const cmp = (a, b) => (streetRank(a.street) - streetRank(b.street)) || a.street.localeCompare(b.street) || a.name.localeCompare(b.name);
  return ZONE_ORDER.filter(z => map[z]).map(z => {
    const list = map[z].slice().sort(cmp);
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
