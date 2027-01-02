// KAYAL FRESH MEAT - order capture + weekly stock counter
// Paste into Extensions > Apps Script of the Google Sheet (replace the old code), then
// Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy (keeps the same URL).
//
// Sheets used:
//   Orders   - one row per order (created automatically; columns are found by their header names)
//   Products - one row per product. Needed headers: a name column (e.g. "Product"), "Weekly Limit",
//              "Ordered This Week" and optionally "Remaining". The product name must match the name in the app.
//
// An order adds its quantities to "Ordered This Week" (and updates "Remaining") only once the customer has
// chosen a payment mode: paid by QR, or cash on delivery. Orders still "பணம் நிலுவை" (pending) are NOT counted,
// and an order updated again later is never counted twice.

var ORDERS_SHEET = "Orders";
var PRODUCTS_SHEET = "Products";

var ORDER_FIELDS = [
  ["orderId", "Order No", /order\s*(no|id|number)/i],
  ["status", "Status", /^status/i],
  ["payMobile", "Paying Mobile", /paying/i],
  ["time", "Created At", /^(created|time|timestamp|order\s*(date|time)|date\s*(&|and)?\s*time)/i],
  ["delivery", "Delivery", /^delivery/i],
  ["name", "Customer Name", /^(customer\s*)?name/i],
  ["mobile", "Mobile", /^mobile$/i],
  ["alt", "Alt Mobile", /alt/i],
  ["address", "Address", /address/i],
  ["area", "Area", /^area/i],
  ["landmark", "Landmark", /landmark/i],
  ["notes", "Notes", /note/i],
  ["items", "Items", /^items$/i],
  ["total", "Total", /^total/i],
  ["itemDetails", "Item Details", /item\s*details/i],
  ["navLink", "Map Link", /map\s*link|nav(igation)?\s*(link|url)|location\s*(link|url)/i], // the customer's shared location as a Google Maps link (the column is added automatically)
  ["homePickup", "Home Pickup", /home\s*pick/i] // "Yes" when the customer collects the order from home (no delivery charge)
];

function isPending_(status) { return /நிலுவை|pending/i.test(String(status || "")); }

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function norm_(s) { return String(s === null || s === undefined ? "" : s).replace(/\s+/g, " ").trim().toLowerCase(); }

// The customer's Google Maps link for an order row: the "Map Link" column if it has one, otherwise the first cell of the row
// (any column, even one with another name) that holds a Google Maps link.
var MAPS_URL_RE = /(?:https?:\/\/)?\S*(?:google\.[a-z.]+\/maps|googleusercontent\.com\/maps|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.|g\.page|g\.co\/kgs|share\.google|maps\.apple\.com)\S*/i;
// Links attached to a cell's text (a clickable label or chip shows words, not the address): all link URLs in one sheet row
function richLinks_(sh, row, width) {
  var out = [];
  try {
    sh.getRange(row, 1, 1, width).getRichTextValues()[0].forEach(function (rt) {
      if (!rt) { return; }
      var u = rt.getLinkUrl(); if (u) { out.push(u); }
      rt.getRuns().forEach(function (run) { var x = run.getLinkUrl(); if (x) { out.push(x); } });
    });
  } catch (e) { /* not available: the plain text is still searched */ }
  return out;
}
function mapLinkInRow_(r, col, extra) {
  var cells = (col ? [r[col - 1]].concat(r) : r.slice()).concat(extra || []);
  for (var i = 0; i < cells.length; i++) {
    var m = MAPS_URL_RE.exec(String(cells[i] === null || cells[i] === undefined ? "" : cells[i]));
    if (m) { var u = m[0].replace(/[).,;]+$/, ""); return clean_(/^https?:/i.test(u) ? u : "https://" + u, 300); }
  }
  return "";
}

// ---------- Orders ----------
function ordersColumns_(sh, readOnly) {
  if (sh.getLastRow() === 0 && !readOnly) { sh.appendRow(ORDER_FIELDS.map(function (f) { return f[1]; })); }
  // Header cells are compared trimmed, with odd spaces (e.g. non-breaking) turned into normal ones
  var headers = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(function (h) {
    return String(h).replace(/[\s\u00a0]+/g, " ").trim();
  });
  var cols = {};
  ORDER_FIELDS.forEach(function (f) {
    for (var i = 0; i < headers.length; i++) {
      if (f[2].test(headers[i])) { cols[f[0]] = i + 1; break; }
    }
    // Columns that must never be missing are added once if the sheet has no matching header
    if (!readOnly && !cols[f[0]] && (f[0] === "itemDetails" || f[0] === "name" || f[0] === "time" || f[0] === "homePickup")) {
      var c = sh.getLastColumn() + 1;
      sh.getRange(1, c).setValue(f[1]);
      cols[f[0]] = c;
    }
  });
  return cols;
}

// Saves the order. Returns true if its quantities must now be counted: the order is no longer pending
// and had not been counted before (it was new, or its previous status was still pending).
function saveOrder_(d) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ORDERS_SHEET) || ss.insertSheet(ORDERS_SHEET);
  var cols = ordersColumns_(sh);
  // The first order that carries a shared location adds a "Map Link" column at the end of the Orders sheet (nothing else is changed)
  if (d.navLink && !cols.navLink) { sh.getRange(1, Math.max(sh.getLastColumn(), 1) + 1).setValue("Map Link"); cols = ordersColumns_(sh); }
  var values = {};
  ORDER_FIELDS.forEach(function (f) { values[f[0]] = d[f[0]] === undefined ? "" : d[f[0]]; });
  values.itemDetails = JSON.stringify(d.itemDetails || []);
  // Website orders follow the same rule: a date in the past (an old page left open) moves to the current delivery date
  try {
    var eff = effectiveDeliveryISO_(), dayNow = orderDeliveryDate_(values.delivery, "");
    if (dayNow && dayNow < eff) { values.delivery = Utilities.formatDate(new Date(eff + "T12:00:00Z"), "UTC", "EEEE, d MMMM yyyy") + " (" + eff + ")"; }
  } catch (eDate) { /* keep the date the customer saw */ }

  var found = 0;
  if (cols.orderId && sh.getLastRow() > 1) {
    var ids = sh.getRange(2, cols.orderId, sh.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) { if (String(ids[i][0]) === String(d.orderId)) { found = i + 2; } }
  }
  var prevStatus = found && cols.status ? sh.getRange(found, cols.status).getValue() : "";
  var width = sh.getLastColumn();
  var row = found ? sh.getRange(found, 1, 1, width).getValues()[0] : new Array(width).fill("");
  // "Created At" is stamped by the server (IST) when the order row is first created and is never overwritten later
  var createdAt = Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyyy-MM-dd HH:mm:ss");
  var stampCreated = !!cols.time && (!found || String(row[cols.time - 1]) === "");
  ORDER_FIELDS.forEach(function (f) {
    if (!cols[f[0]]) { return; }
    if (f[0] === "time") { if (stampCreated) { row[cols.time - 1] = createdAt; } return; }
    row[cols[f[0]] - 1] = values[f[0]];
  });
  if (found) { sh.getRange(found, 1, 1, width).setValues([row]); } else { sh.appendRow(row); }
  if (stampCreated) { sh.getRange(found || sh.getLastRow(), cols.time).setNumberFormat("@").setValue(createdAt); } // keep it as text
  return !isPending_(d.status) && (!found || isPending_(prevStatus));
}

// ---------- Products ----------
// The products of the website (same ids and names as PRODUCTS in src/App.jsx). Sheet rows are matched to these
// leniently (spelling variants, English names like "Beef", extra words), so small naming differences don't matter.
var APP_PRODUCTS = [
  { id: "beef", name: "பீஃப்", alias: ["பீப்", "மாட்டிறைச்சி", "மாட்டுக்கறி", "beef"] },
  { id: "thanikari", name: "தனி கறி", alias: ["தனிக்கறி", "thani kari", "thanikari"] },
  { id: "kottu", name: "கொத்துக்கறி", alias: ["கொத்து கறி", "கொத்துகறி", "kottu kari", "kottukari", "mince", "kheema"] },
  { id: "liver", name: "ஈரல்", alias: ["liver", "eral"] },
  { id: "brain", name: "மூளை", alias: ["brain", "moolai"] },
  { id: "spleen", name: "பல்குத்தி / மண்ணீரல்", alias: ["பல்குத்தி", "மண்ணீரல்", "பால்கட்டி", "palkutti", "spleen", "mannieral"] },
  { id: "kudal", name: "குடல்", alias: ["கொடல்", "கொடலு", "kudal", "kodal", "intestine", "tripe"] },
  { id: "kidney", name: "கிட்னி", alias: ["சிறுநீரகம்", "kidney", "kitni"] },
  { id: "tail", name: "வால்", alias: ["tail", "oxtail"] },
  // last on purpose: its name contains "பீஃப்", so it is recognised first by the word ஊறுகாய் / pickle (see appProduct_)
  { id: "pickle", name: "எலும்பில்லா பீஃப் ஊறுகாய்", alias: ["ஊறுகாய்", "beef pickle", "pickle"] }
];

// Comparison key: Unicode-normalised, without spaces, punctuation, zero-width marks or the Tamil aytham sign (ஃ)
function key_(s) {
  var t = String(s === null || s === undefined ? "" : s);
  if (t.normalize) { t = t.normalize("NFC"); }
  return t.toLowerCase().replace(/[\u200B-\u200D\uFEFF\u0B83]/g, "").replace(/[\s\-_\/\\.,:;()\[\]{}'"]+/g, "");
}

// Which website product does a Products-sheet cell (or an order line) mean? Returns its APP_PRODUCTS entry or null.
function appProduct_(text, id) {
  var k = key_(text), i, a;
  // Pickle lines ("… ஊறுகாய் – 250 கிராம்") must never be counted as beef
  if (k && (k.indexOf("ஊறுகாய்") !== -1 || k.indexOf("pickle") !== -1)) { return APP_PRODUCTS[APP_PRODUCTS.length - 1]; }
  if (id) { for (i = 0; i < APP_PRODUCTS.length; i++) { if (APP_PRODUCTS[i].id === id && k && (key_(APP_PRODUCTS[i].name) === k || APP_PRODUCTS[i].id === k)) { return APP_PRODUCTS[i]; } } }
  for (i = 0; i < APP_PRODUCTS.length; i++) { a = APP_PRODUCTS[i]; if (k && (k === key_(a.name) || k === a.id)) { return a; } }
  for (i = 0; i < APP_PRODUCTS.length; i++) { a = APP_PRODUCTS[i]; if (k.length >= 3 && (k.indexOf(key_(a.name)) !== -1 || key_(a.name).indexOf(k) !== -1)) { return a; } }
  for (i = 0; i < APP_PRODUCTS.length; i++) { a = APP_PRODUCTS[i]; if (k.indexOf(a.id) !== -1) { return a; } }
  // Alternative spellings / English names
  for (i = 0; i < APP_PRODUCTS.length; i++) {
    a = APP_PRODUCTS[i];
    for (var j = 0; j < a.alias.length; j++) { var ak = key_(a.alias[j]); if (k === ak || (ak.length >= 4 && k.indexOf(ak) !== -1)) { return a; } }
  }
  // Same consonants, different vowel signs (e.g. குடல் / கொடல்)
  var sk = skeleton_(text);
  if (sk.length >= 3) {
    for (i = 0; i < APP_PRODUCTS.length; i++) {
      a = APP_PRODUCTS[i];
      if (sk === skeleton_(a.name)) { return a; }
      for (var m = 0; m < a.alias.length; m++) { if (sk === skeleton_(a.alias[m])) { return a; } }
    }
  }
  return null;
}
// Tamil letters without vowel signs / pulli
function skeleton_(s) { return key_(s).replace(/[\u0BBE-\u0BCD\u0BD7]/g, ""); }
function num_(v) { var n = parseFloat(String(v === null || v === undefined ? "" : v).replace(/,/g, "")); return isNaN(n) ? 0 : n; }
function productsInfo_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(PRODUCTS_SHEET);
  if (!sh || sh.getLastRow() < 1) { return null; }
  var headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  function find(re) { for (var i = 0; i < headers.length; i++) { if (re.test(String(headers[i]))) { return i + 1; } } return 0; }
  var info = { sh: sh, name: find(/product|name|பொருள்/i) || 1, limit: find(/limit/i), ordered: find(/ordered/i), remaining: find(/remain|available|left/i) };
  if (!info.ordered) { info.ordered = sh.getLastColumn() + 1; sh.getRange(1, info.ordered).setValue("Ordered This Week"); }
  return info;
}

function numberOrNull_(v) { if (v === "" || v === null || v === undefined) { return null; } var n = Number(v); return isNaN(n) ? null : n; }

// Adds (sign = 1) or removes (sign = -1) an order's quantities from "Ordered This Week".
// Returns the names of ordered products that could not be found in the Products sheet.
function addOrdered_(details, sign) {
  var p = productsInfo_(), missing = [];
  if (!p || !details || !details.length || p.sh.getLastRow() < 2) { return missing; }
  var n = p.sh.getLastRow() - 1;
  var names = p.sh.getRange(2, p.name, n, 1).getValues();
  var ordered = p.sh.getRange(2, p.ordered, n, 1).getValues();
  var limits = p.limit ? p.sh.getRange(2, p.limit, n, 1).getValues() : null;
  var totals = {}; // website product id -> quantity
  details.forEach(function (it) {
    var ap = appProduct_(it.name, it.id) || appProduct_(it.id, it.id);
    var k = ap ? ap.id : "name:" + key_(it.name);
    totals[k] = (totals[k] || 0) + num_(it.quantity);
    totals["label:" + k] = it.name;
  });
  var used = {};
  for (var r = 0; r < n; r++) {
    var ap2 = appProduct_(names[r][0]);
    var k2 = ap2 ? ap2.id : "name:" + key_(names[r][0]);
    var q = totals[k2];
    if (!q || used[k2]) { continue; }
    used[k2] = true;
    var now = Math.max(0, Math.round((num_(ordered[r][0]) + sign * q) * 100) / 100);
    p.sh.getRange(r + 2, p.ordered).setValue(now);
    if (p.remaining && limits && !p.sh.getRange(r + 2, p.remaining).getFormula()) {
      var lim = numberOrNull_(limits[r][0]);
      if (lim !== null) { p.sh.getRange(r + 2, p.remaining).setValue(Math.max(0, Math.round((lim - now) * 100) / 100)); }
    }
  }
  Object.keys(totals).forEach(function (k) {
    if (k.indexOf("label:") === 0 || !totals[k] || used[k]) { return; }
    missing.push(totals["label:" + k]);
  });
  if (missing.length) { Logger.log("Not found in Products sheet: " + missing.join(", ")); }
  return missing;
}

// ---------- Maintenance helpers (run from the Apps Script editor: pick the function > Run > View > Logs) ----------
// checkProducts(): shows which Products-sheet row each website product is matched to, and what is NOT matched.
function checkProducts() {
  var p = productsInfo_(), out = [];
  if (!p || p.sh.getLastRow() < 2) { out.push("No rows found in the Products sheet."); Logger.log(out.join("\n")); return out.join("\n"); }
  var n = p.sh.getLastRow() - 1, names = p.sh.getRange(2, p.name, n, 1).getValues();
  out.push("Columns: name=" + p.name + ", weekly limit=" + (p.limit || "none") + ", ordered=" + p.ordered + ", remaining=" + (p.remaining || "none"));
  var seen = {}, unknown = [];
  names.forEach(function (row, i) {
    if (!String(row[0]).trim()) { return; }
    var ap = appProduct_(row[0]);
    if (ap) { (seen[ap.id] = seen[ap.id] || []).push((i + 2) + " (\"" + String(row[0]).trim() + "\")"); }
    else { unknown.push("row " + (i + 2) + " (\"" + String(row[0]).trim() + "\")"); }
  });
  APP_PRODUCTS.forEach(function (a) {
    var rows = seen[a.id];
    if (!rows) { out.push("MISSING  " + a.name + " : no matching row in the Products sheet - add a row named exactly \"" + a.name + "\""); }
    else if (rows.length > 1) { out.push("WARNING  " + a.name + " : matches rows " + rows.join(", ") + " - only the FIRST row is updated"); }
    else { out.push("OK       " + a.name + " -> row " + rows[0]); }
  });
  unknown.forEach(function (u) { out.push("IGNORED  " + u + " : not a website product"); });
  Logger.log(out.join("\n"));
  return out.join("\n");
}

function createdDay_(v) {
  if (v instanceof Date) { return Utilities.formatDate(v, ANALYTICS_TZ, "yyyy-MM-dd"); }
  var s = String(v === null || v === undefined ? "" : v).trim();
  if (/^\d{4}-\d{2}-\d{2}[ T]\d/.test(s) && s.indexOf("Z") === -1 && s.indexOf("T") === -1) { return s.substring(0, 10); }
  var t = Date.parse(s);
  return isNaN(t) ? "" : Utilities.formatDate(new Date(t), ANALYTICS_TZ, "yyyy-MM-dd");
}

// Monday-Saturday orders are counted for the coming Sunday: a "week" starts on the last Sunday (IST).
function weekStart_() {
  var now = new Date();
  var sinceSunday = Number(Utilities.formatDate(now, ANALYTICS_TZ, "u")) % 7; // ISO weekday: Mon=1 ... Sun=7
  return Utilities.formatDate(new Date(now.getTime() - sinceSunday * 86400000), ANALYTICS_TZ, "yyyy-MM-dd");
}
// Items of a hand-entered (Delivery Plan) order in the shape addOrdered_ expects: product id (not the size line), name, quantity
function stockDetails_(items) {
  return (items || []).map(function (it) { return { id: it.pid || it.id || "", name: it.name, quantity: num_(it.quantity) }; });
}
// Does an order created at this time belong to the current week's stock counts?
function countsForStock_(created) { var day = createdDay_(created); return !!day && day >= weekStart_(); }
// Weekly limit check for hand-entered orders: returns the products whose weekly limit this order would exceed
// (an edit only has to fit what is left after taking its own old quantities out).
function overLimit_(items, oldItems) {
  var p = productsInfo_(), over = [];
  if (!p || !p.limit || p.sh.getLastRow() < 2) { return over; }
  var n = p.sh.getLastRow() - 1;
  var names = p.sh.getRange(2, p.name, n, 1).getValues();
  var ordered = p.sh.getRange(2, p.ordered, n, 1).getValues();
  var limits = p.sh.getRange(2, p.limit, n, 1).getValues();
  function sum(list) {
    var t = {}, label = {};
    stockDetails_(list).forEach(function (it) {
      var ap = appProduct_(it.name, it.id) || appProduct_(it.id, it.id);
      var k = ap ? ap.id : "name:" + key_(it.name);
      t[k] = (t[k] || 0) + num_(it.quantity); label[k] = ap ? ap.name : it.name;
    });
    return { t: t, label: label };
  }
  var want = sum(items), had = sum(oldItems || []), seen = {};
  for (var r = 0; r < n; r++) {
    var ap2 = appProduct_(names[r][0]);
    var k2 = ap2 ? ap2.id : "name:" + key_(names[r][0]);
    if (seen[k2] || !want.t[k2]) { continue; }
    seen[k2] = true;
    var lim = numberOrNull_(limits[r][0]);
    if (lim === null) { continue; }
    var free = Math.max(0, Math.round((lim - (num_(ordered[r][0]) - (had.t[k2] || 0))) * 100) / 100);
    if (want.t[k2] > free + 0.0001) { over.push({ name: want.label[k2], limit: lim, left: free, wanted: Math.round(want.t[k2] * 100) / 100 }); }
  }
  return over;
}

// The website order code (doPost) uses the script lock, the planner the document lock: take the script lock too
// whenever the Products sheet is changed, so the two can never overwrite each other's counts.
function withScriptLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { try { lock.releaseLock(); } catch (e) { /* not held */ } }
}

// rebuildOrderedThisWeek(): recalculates "Ordered This Week" (and "Remaining") for every product from the Orders sheet:
// all orders created since the last Sunday (IST) that are no longer "pending" (website orders from the Orders sheet and
// hand-entered orders from the Delivery Plan sheet). Use it once to repair stock counts;
// it replaces the current numbers in the Products sheet.
function rebuildOrderedThisWeek() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var osh = ss.getSheetByName(ORDERS_SHEET), p = productsInfo_();
  var dsh = ss.getSheetByName(DELIVERY_SHEET);
  var hasOrders = osh && osh.getLastRow() >= 2, hasManual = dsh && dsh.getLastRow() >= 2;
  if ((!hasOrders && !hasManual) || !p || p.sh.getLastRow() < 2) { Logger.log("Nothing to rebuild (Orders or Products sheet is empty)."); return "empty"; }
  var weekStart = weekStart_();
  var totals = {}, counted = 0;
  function addTotals(details) {
    details.forEach(function (it) {
      var ap = appProduct_(it.name, it.id) || appProduct_(it.id, it.id);
      var k = ap ? ap.id : "name:" + key_(it.name);
      totals[k] = (totals[k] || 0) + num_(it.quantity);
    });
  }
  if (hasOrders) {
    var cols = ordersColumns_(osh);
    osh.getRange(2, 1, osh.getLastRow() - 1, osh.getLastColumn()).getValues().forEach(function (r) {
      if (cols.status && isPending_(r[cols.status - 1])) { return; }
      if (!cols.time || createdDay_(r[cols.time - 1]) < weekStart) { return; }
      var details; try { details = JSON.parse(r[cols.itemDetails - 1] || "[]"); } catch (e) { return; }
      counted++;
      addTotals(details);
    });
  }
  if (hasManual) { // hand-entered orders count too
    dsh.getRange(2, 1, dsh.getLastRow() - 1, DELIVERY_HEADERS.length).getValues().forEach(function (r) {
      if (String(r[0]) === "" || createdDay_(r[DP.created - 1]) < weekStart) { return; }
      var items; try { items = JSON.parse(r[DP.details - 1] || "[]"); } catch (e) { return; }
      counted++;
      addTotals(stockDetails_(items));
    });
  }
  var n = p.sh.getLastRow() - 1, names = p.sh.getRange(2, p.name, n, 1).getValues();
  var limits = p.limit ? p.sh.getRange(2, p.limit, n, 1).getValues() : null, used = {}, log = [];
  for (var i = 0; i < n; i++) {
    var ap2 = appProduct_(names[i][0]), k2 = ap2 ? ap2.id : "name:" + key_(names[i][0]);
    if (!String(names[i][0]).trim() || used[k2]) { continue; }
    used[k2] = true;
    var v = Math.round((totals[k2] || 0) * 100) / 100;
    p.sh.getRange(i + 2, p.ordered).setValue(v);
    if (p.remaining && limits && !p.sh.getRange(i + 2, p.remaining).getFormula()) {
      var lim = numberOrNull_(limits[i][0]);
      if (lim !== null) { p.sh.getRange(i + 2, p.remaining).setValue(Math.max(0, Math.round((lim - v) * 100) / 100)); }
    }
    log.push(String(names[i][0]).trim() + " = " + v);
  }
  var msg = "Rebuilt from " + counted + " order(s) created since " + weekStart + ": " + log.join(", ");
  Logger.log(msg);
  return msg;
}

// ---------- Website analytics ----------
// Sheet "Website Analytics"  (created automatically)
//   A:D  Daily summary  - Date | Page Views | Unique Visitors | New Visitors
//   F:K  Visitor list   - Visitor ID | First Seen | Last Seen | Last Visit Date | Total Visits | Days Visited
//   M:N  Control block  - lifetime page-view counter, last "reset today" marker, last full reset
// Sheet "Website Analytics Log" (created automatically) - one row per page view.
// A "calendar day" is the day in ANALYTICS_TZ. Admin access key: Project Settings > Script properties >
// ANALYTICS_ADMIN_KEY (never put it in the code). Only anonymous data is stored: no IP address, no names or phones.
var ANALYTICS_SHEET = "Website Analytics";
var ANALYTICS_LOG_SHEET = "Website Analytics Log";
var ANALYTICS_TZ = "Asia/Kolkata";
var AN = { date: 1, views: 2, unique: 3, fresh: 4, vid: 6, first: 7, last: 8, lastDay: 9, visits: 10, days: 11, ctlLabel: 13, ctlValue: 14 };
var AN_HEADERS = ["Date", "Page Views", "Unique Visitors", "New Visitors", "", "Visitor ID", "First Seen", "Last Seen", "Last Visit Date", "Total Visits", "Days Visited"];
var LOG_HEADERS = ["Date", "Time (IST)", "Visitor ID", "Source", "UTM Source", "UTM Medium", "UTM Campaign", "Referrer Domain", "Referrer URL", "Page", "Device", "Browser", "OS", "City", "Region", "Country", "New Visitor", "First Visit Today"];
var CTL_VIEWS_ROW = 2, CTL_RESETDAY_ROW = 3, CTL_RESETLOG_ROW = 4, CTL_FULLRESET_ROW = 5;
var RESET_TODAY_PHRASE = "RESET TODAY";
var RESET_ALL_PHRASE = "RESET ALL ANALYTICS";

function dayKey_(v) {
  if (v instanceof Date) { return Utilities.formatDate(v, ANALYTICS_TZ, "yyyy-MM-dd"); }
  return String(v === null || v === undefined ? "" : v).trim();
}

// Text that came from a visitor's browser: strip control characters, limit length and make sure a
// spreadsheet can never read it as a formula.
function clean_(v, max) {
  var t = String(v === null || v === undefined ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (t.length > max) { t = t.substring(0, max); }
  if (/^[=+\-@]/.test(t)) { t = " " + t; }
  return t;
}

// Appending below the last grid row would fail, so add rows first.
function ensureRows_(sh, row) {
  var max = sh.getMaxRows();
  if (row > max) { sh.insertRowsAfter(max, Math.max(row - max, 1000)); }
}

function analyticsSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ANALYTICS_SHEET);
  if (!sh) {
    sh = ss.insertSheet(ANALYTICS_SHEET);
    sh.getRange(1, 1, 1, AN_HEADERS.length).setValues([AN_HEADERS]).setFontWeight("bold");
    [AN.date, AN.vid, AN.lastDay].forEach(function (c) { sh.getRange(1, c, sh.getMaxRows(), 1).setNumberFormat("@"); });
    sh.setFrozenRows(1);
  }
  return sh;
}

function logSheet_(create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ANALYTICS_LOG_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(ANALYTICS_LOG_SHEET);
    sh.getRange(1, 1, 1, LOG_HEADERS.length).setValues([LOG_HEADERS]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}

function lastRowInCol_(sh, col) {
  var n = sh.getLastRow();
  if (n < 1) { return 0; }
  var vals = sh.getRange(1, col, n, 1).getValues();
  for (var i = vals.length - 1; i >= 0; i--) { if (String(vals[i][0]) !== "") { return i + 1; } }
  return 0;
}

// Row (>= 2) whose cell in `col` equals `text`, or 0. Searches rows 2..last.
function findRow_(sh, col, last, text) {
  if (last < 2) { return 0; }
  var cell = sh.getRange(2, col, last - 1, 1).createTextFinder(text).matchEntireCell(true).matchCase(true).findNext();
  return cell ? cell.getRow() : 0;
}

// ----- control block (M:N): lifetime page views + reset markers -----
function setCtl_(sh, row, value, asText) {
  var r = sh.getRange(row, AN.ctlValue);
  if (asText) { r.setNumberFormat("@"); }
  r.setValue(value);
}
function getCtl_(sh, row) { return sh.getRange(row, AN.ctlValue).getValue(); }

// Lifetime page views is its own counter, so "Reset Today's Counts" can leave it untouched.
// First use (or an older install): start from the sum of the daily rows.
function lifetimeViews_(sh) {
  var v = getCtl_(sh, CTL_VIEWS_ROW);
  if (v === "" || v === null || v === undefined) {
    var aLast = lastRowInCol_(sh, AN.date), sum = 0;
    if (aLast >= 2) { sh.getRange(2, AN.views, aLast - 1, 1).getValues().forEach(function (r) { sum += Number(r[0]) || 0; }); }
    sh.getRange(1, AN.ctlLabel, 5, 1).setValues([["Lifetime Totals"], ["Lifetime Page Views"], ["Today Reset Day"], ["Log Row At Reset"], ["Last Full Reset"]]);
    setCtl_(sh, CTL_VIEWS_ROW, sum);
    return sum;
  }
  return Number(v) || 0;
}

// ----- traffic source -----
function hostOf_(url) {
  var m = /^[a-z][a-z0-9+.\-]*:\/\/([^\/?#:]+)/i.exec(String(url || ""));
  return m ? m[1].toLowerCase().replace(/^www\./, "") : "";
}
// Maps a tag value (utm_source) or a referrer host to one of: WhatsApp, Google, Facebook, Instagram, or "" if unknown.
function sourceName_(s) {
  s = String(s || "").toLowerCase();
  if (!s) { return ""; }
  if (/whatsapp|^wa$|(^|\.)wa\.me$/.test(s)) { return "WhatsApp"; }
  if (/instagram|^ig$|^insta$|(^|\.)instagr\.am$/.test(s)) { return "Instagram"; }
  if (/facebook|^fb$|^fb\.|(^|\.)fb\.(com|me|watch)$|(^|\.)fbcdn\./.test(s)) { return "Facebook"; }
  if (/(^|\.)google\.[a-z.]{2,}$|googlequicksearchbox|^google$|^goog$|^gmb$/.test(s)) { return "Google"; }
  return "";
}
// Priority: explicit UTM tag > referrer > in-app browser hint (Instagram / Facebook apps) > Direct
function classifySource_(utmSource, referrer, inApp) {
  var u = String(utmSource || "").trim();
  if (u) { return sourceName_(u) || "Other"; }
  var host = hostOf_(referrer);
  if (host) { return sourceName_(host) || "Other"; }
  if (inApp === "Instagram" || inApp === "Facebook") { return inApp; }
  return "Direct";
}


// Counts one page view (daily + lifetime + log). Runs under the analytics lock (see analyticsRoute_), so two
// simultaneous requests can never both treat the same visitor as new / first-of-the-day.
function trackVisit_(d) {
  var vid = String(d.visitorId || "").trim();
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(vid)) { return { success: false, error: "bad_visitor_id" }; }

  // Light flood protection: ignore a single visitor ID sending more than 60 hits a minute
  try {
    var cache = CacheService.getScriptCache(), ck = "pv_" + vid, n0 = Number(cache.get(ck)) || 0;
    if (n0 >= 60) { return { success: true, throttled: true }; }
    cache.put(ck, String(n0 + 1), 60);
  } catch (e) { /* cache problems must never stop counting */ }

  var sh = analyticsSheet_();
  var now = new Date();
  var today = dayKey_(now);
  var life = lifetimeViews_(sh);

  // 1) Visitor list: lifetime uniqueness (one row per Visitor ID) and once-per-day uniqueness (Last Visit Date)
  var vLast = lastRowInCol_(sh, AN.vid);
  var vRow = findRow_(sh, AN.vid, vLast, vid);
  var isNew = false, firstToday = false;
  if (vRow) {
    var cur = sh.getRange(vRow, AN.last, 1, 4).getValues()[0]; // Last Seen, Last Visit Date, Total Visits, Days Visited
    var days = Number(cur[3]) || 0;
    if (dayKey_(cur[1]) !== today) { firstToday = true; days += 1; }
    var r = sh.getRange(vRow, AN.last, 1, 4);
    r.setNumberFormats([["yyyy-mm-dd hh:mm:ss", "@", "0", "0"]]);
    r.setValues([[now, today, (Number(cur[2]) || 0) + 1, days]]);
  } else {
    isNew = true; firstToday = true;
    var vr = Math.max(vLast, 1) + 1;
    ensureRows_(sh, vr);
    var nr = sh.getRange(vr, AN.vid, 1, 6);
    nr.setNumberFormats([["@", "yyyy-mm-dd hh:mm:ss", "yyyy-mm-dd hh:mm:ss", "@", "0", "0"]]);
    nr.setValues([[vid, now, now, today, 1, 1]]);
  }

  // 2) Daily summary row for today
  var aLast = lastRowInCol_(sh, AN.date);
  var dRow = findRow_(sh, AN.date, aLast, today);
  if (dRow) {
    var dv = sh.getRange(dRow, AN.views, 1, 3).getValues()[0];
    sh.getRange(dRow, AN.views, 1, 3).setValues([[(Number(dv[0]) || 0) + 1, (Number(dv[1]) || 0) + (firstToday ? 1 : 0), (Number(dv[2]) || 0) + (isNew ? 1 : 0)]]);
  } else {
    var dr0 = Math.max(aLast, 1) + 1;
    ensureRows_(sh, dr0);
    var dr = sh.getRange(dr0, AN.date, 1, 4);
    dr.setNumberFormats([["@", "0", "0", "0"]]);
    dr.setValues([[today, 1, firstToday ? 1 : 0, isNew ? 1 : 0]]);
  }

  // 3) Lifetime page views
  setCtl_(sh, CTL_VIEWS_ROW, life + 1);

  // 4) Activity log row (anonymous: no IP address, no personal details)
  var referrer = clean_(d.referrer, 300);
  var device = /^(Mobile|Desktop|Tablet)$/.test(String(d.device)) ? d.device : "Other";
  var row = [
    today, Utilities.formatDate(now, ANALYTICS_TZ, "HH:mm:ss"), vid,
    classifySource_(d.utmSource, referrer, d.inApp),
    clean_(d.utmSource, 60), clean_(d.utmMedium, 60), clean_(d.utmCampaign, 80),
    clean_(hostOf_(referrer), 100), referrer, clean_(d.page || "/", 200),
    device, clean_(d.browser, 40), clean_(d.os, 40),
    clean_(d.city, 60), clean_(d.region, 60), clean_(d.country, 60),
    isNew ? "Yes" : "No", firstToday ? "Yes" : "No"
  ];
  var log = logSheet_(true);
  var lr = Math.max(log.getLastRow(), 1) + 1;
  ensureRows_(log, lr);
  var lg = log.getRange(lr, 1, 1, LOG_HEADERS.length);
  lg.setNumberFormat("@");
  lg.setValues([row]);
  return { success: true };
}

// ---------- Admin: authorisation ----------
function safeEq_(a, b) {
  var r = a.length ^ b.length, n = Math.max(a.length, b.length);
  for (var i = 0; i < n; i++) { r |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); }
  return r === 0;
}
// Returns null when the key is right, otherwise an error object. 10 wrong keys in 10 minutes blocks further tries for a while.
function analyticsAuth_(d) {
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get("an_fail")) || 0;
  if (fails >= 10) { return { success: false, error: "too_many_attempts" }; }
  var props = PropertiesService.getScriptProperties(), all = props.getProperties();
  var key = all["ANALYTICS_ADMIN_KEY"];
  if (!key) { return { success: false, error: "not_configured" }; }
  var given = String(d.key || "");
  // Roles: the admin key opens everything. Each salesman has his own password, kept as a Script property named SALESMAN_<Name>
  // (the old single DELIVERY_KEY still works and shows as "Salesman"). A salesman opens only what REP_ALLOWED_ lists.
  var role = "", id = "", name = "", matches = 0;
  if (safeEq_(given, String(key))) { role = "admin"; id = "admin"; name = String(all["ADMIN_NAME"] || "Admin"); }
  else {
    var names = Object.keys(all);
    for (var n = 0; n < names.length; n++) {   // every password is compared (no early exit)
      var pn = names[n], isMan = pn.indexOf("SALESMAN_") === 0 && pn.length > 9, isOld = pn === "DELIVERY_KEY";
      if (!(isMan || isOld) || !all[pn] || String(all[pn]) === String(key)) { continue; }
      if (safeEq_(given, String(all[pn]))) { matches++; if (!role) { role = "rep"; id = isOld ? "legacy" : pn.substring(9); name = isOld ? "Salesman" : pn.substring(9).replace(/_/g, " "); } }
    }
  }
  if (role === "rep" && matches > 1) { return { success: false, error: "shared_password" }; }   // two logins with the same password: refuse, so nobody is silently signed in as the other
  if (!role) { cache.put("an_fail", String(fails + 1), 600); return { success: false, error: "unauthorized" }; }
  if (fails) { cache.remove("an_fail"); }
  ROLE_ = role; USER_ID_ = id; USER_NAME_ = name.substring(0, 30);
  ZONES_ALLOWED_ = role === "rep" ? parseZones_(all["ZONES_" + id]) : null;
  return null;
}
var ROLE_ = "", USER_ID_ = "", USER_NAME_ = "";   // who is logged in for the request being handled: "admin" or "rep", his id and the name shown in the welcome line
// Zones the admin gave to a salesman (Script property ZONES_<id>, e.g. "Zone 1,Zone 2,Home Pickup"). null = no limit (all zones).
var ZONES_ALLOWED_ = null;
function parseZones_(v) {
  var list = String(v || "").split(",").map(function (z) { return z.trim(); }).filter(function (z) { return DELIVERY_ZONES.indexOf(z) >= 0; });
  return list.length ? list : null;
}
function zoneOk_(zone) { return !ZONES_ALLOWED_ || ZONES_ALLOWED_.indexOf(String(zone)) >= 0; }
function sessId_() { return ROLE_ === "admin" ? "admin" : "rep_" + USER_ID_; }
// What the salesman key may do: see the orders and mark them delivered / not delivered / paid. Nothing else.
var REP_ALLOWED_ = { "delivery-bundle": 1, "delivery-list": 1, "delivery-orders": 1, "delivery-pay-list": 1, "delivery-pay-set": 1, "delivery-store-get": 1, "delivery-login": 1, "delivery-logout": 1 };

// ---------- Admin: statistics ----------
function logRow_(v) {
  return {
    date: String(v[0]), time: String(v[1]), visitor: String(v[2]).substring(0, 8), source: String(v[3]),
    referrer: String(v[7]), page: String(v[9]), device: String(v[10]), browser: String(v[11]), os: String(v[12]),
    city: String(v[13]), region: String(v[14]), country: String(v[15])
  };
}

// Traffic sources for today (log rows are chronological, so read backwards until the date changes)
function sourcesToday_(today, afterRow) {
  var log = logSheet_(false), counts = {};
  if (!log) { return counts; }
  var floor = Math.max(afterRow, 1), end = log.getLastRow();
  while (end > floor) {
    var start = Math.max(end - 999, floor + 1);
    var vals = log.getRange(start, 1, end - start + 1, 4).getValues(), stop = false;
    for (var i = vals.length - 1; i >= 0; i--) {
      if (String(vals[i][0]) !== today) { stop = true; break; }
      var s = String(vals[i][3]) || "Other";
      counts[s] = (counts[s] || 0) + 1;
    }
    if (stop) { break; }
    end = start - 1;
  }
  return counts;
}

function analyticsStats_() {
  var sh = analyticsSheet_();
  var today = dayKey_(new Date());
  var lifetime = lifetimeViews_(sh);
  var aLast = lastRowInCol_(sh, AN.date);
  var viewsToday = 0, uniqueToday = 0, daily = [];
  if (aLast >= 2) {
    var rows = sh.getRange(2, 1, aLast - 1, 4).getValues();
    rows.forEach(function (row) {
      if (dayKey_(row[0]) === today) { viewsToday = Number(row[1]) || 0; uniqueToday = Number(row[2]) || 0; }
    });
    for (var i = rows.length - 1; i >= 0 && daily.length < 30; i--) {
      daily.push({ date: dayKey_(rows[i][0]), views: Number(rows[i][1]) || 0, unique: Number(rows[i][2]) || 0, fresh: Number(rows[i][3]) || 0 });
    }
  }
  var resetDay = dayKey_(getCtl_(sh, CTL_RESETDAY_ROW));
  var resetLog = resetDay === today ? Number(getCtl_(sh, CTL_RESETLOG_ROW)) || 0 : 0;
  var log = logSheet_(false), recent = [];
  if (log && log.getLastRow() >= 2) {
    var last = log.getLastRow(), from = Math.max(2, last - 24);
    log.getRange(from, 1, last - from + 1, LOG_HEADERS.length).getValues().reverse().forEach(function (v) { recent.push(logRow_(v)); });
  }
  return {
    success: true, date: today, pageViewsToday: viewsToday, uniqueToday: uniqueToday,
    pageViewsTotal: lifetime, uniqueTotal: Math.max(0, lastRowInCol_(sh, AN.vid) - 1),
    dailyCount: Math.max(0, aLast - 1), daily: daily, recent: recent, sourcesToday: sourcesToday_(today, resetLog),
    updatedAt: new Date().toISOString()
  };
}

// ---------- Admin: export (paged, so large logs never hit response limits) ----------
function analyticsExport_(d) {
  var part = d.part === "daily" ? "daily" : "activity";
  var offset = Math.max(0, parseInt(d.offset, 10) || 0);
  var limit = Math.min(5000, Math.max(1, parseInt(d.limit, 10) || 2000));
  var sh, header, width, total;
  if (part === "daily") {
    sh = analyticsSheet_(); header = ["Date", "Page Views", "Unique Visitors", "New Visitors"]; width = 4;
    total = Math.max(0, lastRowInCol_(sh, AN.date) - 1);
  } else {
    sh = logSheet_(true); header = LOG_HEADERS; width = LOG_HEADERS.length;
    total = Math.max(0, sh.getLastRow() - 1);
  }
  var n = Math.max(0, Math.min(limit, total - offset));
  var rows = n ? sh.getRange(2 + offset, 1, n, width).getValues().map(function (r) {
    return r.map(function (v) { return v instanceof Date ? dayKey_(v) : v; });
  }) : [];
  return { success: true, part: part, header: header, rows: rows, total: total, offset: offset, next: offset + n, done: offset + n >= total };
}

// ---------- Admin: resets ----------
// Zeroes today's page views / unique visitors. History and the lifetime totals are kept.
function resetToday_() {
  var sh = analyticsSheet_();
  var today = dayKey_(new Date());
  var aLast = lastRowInCol_(sh, AN.date);
  var dRow = findRow_(sh, AN.date, aLast, today);
  if (dRow) { sh.getRange(dRow, AN.views, 1, 3).setValues([[0, 0, 0]]); }
  // Visitors seen today may be counted as unique again after the reset (the visitor rows themselves stay)
  var vLast = lastRowInCol_(sh, AN.vid);
  if (vLast >= 2) {
    var rng = sh.getRange(2, AN.lastDay, vLast - 1, 3); // Last Visit Date, Total Visits, Days Visited
    var vals = rng.getValues(), changed = false;
    vals.forEach(function (v) {
      if (dayKey_(v[0]) === today) { v[0] = ""; v[2] = Math.max(0, (Number(v[2]) || 0) - 1); changed = true; }
    });
    if (changed) { rng.setValues(vals); }
  }
  lifetimeViews_(sh); // make sure the control block exists
  setCtl_(sh, CTL_RESETDAY_ROW, today, true);
  setCtl_(sh, CTL_RESETLOG_ROW, logSheet_(true).getLastRow());
  return { success: true, resetDay: today };
}

// Clears daily history, the visitor list, the lifetime counter and the activity log. Orders / Products are never touched.
function resetAll_() {
  var sh = analyticsSheet_();
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), AN.days).clearContent();
  sh.getRange(1, AN.ctlLabel, 5, 1).setValues([["Lifetime Totals"], ["Lifetime Page Views"], ["Today Reset Day"], ["Log Row At Reset"], ["Last Full Reset"]]);
  setCtl_(sh, CTL_VIEWS_ROW, 0);
  setCtl_(sh, CTL_RESETDAY_ROW, "", true);
  setCtl_(sh, CTL_RESETLOG_ROW, 0);
  setCtl_(sh, CTL_FULLRESET_ROW, Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyyy-MM-dd HH:mm:ss"), true);
  var log = logSheet_(true);
  if (log.getLastRow() > 1) { log.getRange(2, 1, log.getLastRow() - 1, LOG_HEADERS.length).clearContent(); }
  return { success: true };
}

// ---------- Delivery plan (manual orders entered by the shop for delivery planning) ----------
// Sheet "Delivery Plan" (created automatically). Admin only: uses the same ANALYTICS_ADMIN_KEY and the same
// separate lock as the analytics. It never touches the Orders / Products sheets.
var DELIVERY_SHEET = "Delivery Plan";
var DELIVERY_HEADERS = ["ID", "Delivery Date", "Zone", "Street", "Customer Name", "Mobile", "Address", "Items", "Items Value", "Delivery Charge", "Total", "Item Details", "Created At", "Updated At", "Payment", "Add On"];
var DP = { id: 1, date: 2, zone: 3, street: 4, name: 5, mobile: 6, address: 7, items: 8, subtotal: 9, charge: 10, total: 11, details: 12, created: 13, updated: 14, payment: 15, addOn: 16 };
var DELIVERY_ZONES = ["Zone 1", "Zone 2", "Zone 3", "Home Pickup", "Unassigned"];
var HOME_PICKUP = "Home Pickup";
var DP_FORMATS = ["@", "@", "@", "@", "@", "@", "@", "@", "0", "0", "0", "@", "@", "@", "@", "@"];

function deliverySheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(DELIVERY_SHEET);
  if (!sh) {
    sh = ss.insertSheet(DELIVERY_SHEET);
    sh.getRange(1, 1, 1, DELIVERY_HEADERS.length).setValues([DELIVERY_HEADERS]).setFontWeight("bold");
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < DELIVERY_HEADERS.length) { // sheet made before the Payment column existed
    var have = sh.getLastColumn();
    sh.getRange(1, have + 1, 1, DELIVERY_HEADERS.length - have).setValues([DELIVERY_HEADERS.slice(have)]).setFontWeight("bold");
  }
  return sh;
}

function deliveryEntry_(r) {
  var items = [];
  try { items = JSON.parse(r[DP.details - 1] || "[]"); } catch (e) { items = []; }
  return {
    id: String(r[DP.id - 1]), deliveryDate: dayKey_(r[DP.date - 1]), zone: String(r[DP.zone - 1]), street: String(r[DP.street - 1]),
    name: String(r[DP.name - 1]), mobile: String(r[DP.mobile - 1]), address: String(r[DP.address - 1]), items: items,
    subtotal: Number(r[DP.subtotal - 1]) || 0, deliveryCharge: Number(r[DP.charge - 1]) || 0, total: Number(r[DP.total - 1]) || 0,
    createdAt: String(r[DP.created - 1]), addOn: String(r[DP.addOn - 1] || ""),
    payment: String(r[DP.payment - 1]) === "Paid" ? "Paid" : "COD" // hand-entered orders without a Payment value are cash on delivery
  };
}

// Entries of one delivery date (if d.date is given) plus the list of dates that have entries
function deliveryList_(d) {
  var sh = deliverySheet_(), last = lastRowInCol_(sh, DP.id), entries = [], counts = {};
  if (last >= 2) {
    sh.getRange(2, 1, last - 1, DELIVERY_HEADERS.length).getValues().forEach(function (r) {
      if (String(r[0]) === "") { return; }
      var e = deliveryEntry_(r);
      if (!zoneOk_(e.zone)) { return; }   // a salesman never gets the hand-entered orders of a zone that is not his
      counts[e.deliveryDate] = (counts[e.deliveryDate] || 0) + 1;
      if (!d.date || e.deliveryDate === String(d.date)) { entries.push(e); }
    });
  }
  var dates = Object.keys(counts).sort().reverse().map(function (k) { return { date: k, count: counts[k] }; });
  return { success: true, entries: entries, dates: dates };
}

function deliveryValid_(d) {
  var e = d.entry || {};
  var name = clean_(e.name, 80), street = clean_(e.street, 80), address = clean_(e.address, 300);
  var mobile = String(e.mobile || "").replace(/\s/g, "");
  if (!name) { return { error: "Customer name is required." }; }
  if (!/^[6-9]\d{9}$/.test(mobile)) { return { error: "Mobile must be a valid 10-digit number." }; }
  if (!address) { return { error: "Address is required." }; }
  if (!street && e.zone !== HOME_PICKUP) { return { error: "Street is required." }; } // not needed for a home pickup
  if (DELIVERY_ZONES.indexOf(e.zone) < 0) { return { error: "Zone is not valid." }; }
  var date = String(e.deliveryDate || "");
  var t = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + "T00:00:00Z") : null;
  if (!t || isNaN(t.getTime()) || t.toISOString().substring(0, 10) !== date) { return { error: "Delivery date is not valid." }; }
  if (!Array.isArray(e.items) || e.items.length < 1 || e.items.length > 40) { return { error: "Add at least one item." }; }
  var items = [], subtotal = 0, bad = false;
  e.items.forEach(function (it) {
    var q = Number(it.quantity), a = Number(it.amount), nm = clean_(it.name, 80);
    if (!nm || !(q > 0 && q <= 1000) || !(a >= 0 && a <= 100000) || a !== Math.round(a)) { bad = true; return; }
    items.push({ id: clean_(it.id, 40), pid: clean_(it.pid, 40), name: nm, quantity: q, qtyText: clean_(it.qtyText, 40), amount: a });
    subtotal += a;
  });
  if (bad) { return { error: "An item is not valid." }; }
  var charge = Number(e.deliveryCharge) || 0;
  if (!(charge >= 0 && charge <= 500) || charge !== Math.round(charge)) { return { error: "Delivery charge is not valid." }; }
  return { ok: { id: String(e.id || ""), date: date, zone: e.zone, street: street, name: name, mobile: mobile, address: address, items: items, subtotal: subtotal, charge: charge, total: subtotal + charge, payment: e.payment === "Paid" ? "Paid" : "COD", addOn: clean_(e.addOn, 200) } };
}

// Adds a new entry, or replaces the entry with the same ID
function deliverySave_(d) {
  var v = deliveryValid_(d);
  if (v.error) { return { success: false, error: v.error }; }
  var x = v.ok, sh = deliverySheet_(), last = lastRowInCol_(sh, DP.id);
  var row = x.id ? findRow_(sh, DP.id, last, x.id) : 0;
  var now = Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyyy-MM-dd HH:mm:ss");
  var created = row ? String(sh.getRange(row, DP.created).getValue()) : now;
  var oldItems = [];
  if (row) { try { oldItems = JSON.parse(String(sh.getRange(row, DP.details).getValue() || "[]")); } catch (e) { oldItems = []; } }
  if (countsForStock_(created)) { // a hand-entered order may not go past the weekly limit
    var over = withScriptLock_(function () { return overLimit_(x.items, oldItems); });
    if (over.length) {
      return { success: false, error: "limit", over: over, message: "Weekly limit reached: " + over.map(function (o) { return o.name + " (only " + o.left + " left, you entered " + o.wanted + ")"; }).join(", ") };
    }
  }
  // A new order is never put on a delivery date that has already passed or is still inside the closure window:
  // it goes to the special delivery date when one is set, else to the next Sunday.
  var movedFrom = "";
  if (!row && String(x.date) < effectiveDeliveryISO_()) { movedFrom = x.date; x.date = effectiveDeliveryISO_(); }
  var id = row ? x.id : "D" + Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyMMddHHmmss") + Math.floor(Math.random() * 900 + 100);
  var itemsText = x.items.map(function (i) { return i.name + ": " + i.qtyText + " - Rs." + i.amount; }).join("\n");
  var values = [id, x.date, x.zone, x.street, x.name, x.mobile, x.address, itemsText, x.subtotal, x.charge, x.total, JSON.stringify(x.items), created, now, x.payment, x.addOn];
  var target = row || Math.max(last, 1) + 1;
  ensureRows_(sh, target);
  var rng = sh.getRange(target, 1, 1, DELIVERY_HEADERS.length);
  rng.setNumberFormats([DP_FORMATS]);
  rng.setValues([values]);
  // Products sheet: a hand-entered order counts like a website order (an edit only adds the difference)
  var stockUpdated = countsForStock_(created), missing = [];
  if (stockUpdated) {
    missing = withScriptLock_(function () {
      if (oldItems.length) { addOrdered_(stockDetails_(oldItems), -1); }
      return addOrdered_(stockDetails_(x.items), 1);
    });
  }
  return { success: true, entry: deliveryEntry_(values), stockUpdated: stockUpdated, notFoundInProducts: missing, movedFrom: movedFrom };
}

function deliveryDelete_(d) {
  var sh = deliverySheet_(), last = lastRowInCol_(sh, DP.id);
  var row = findRow_(sh, DP.id, last, String(d.id || ""));
  if (!row) { return { success: false, error: "not_found" }; }
  var created = String(sh.getRange(row, DP.created).getValue()), items = [];
  try { items = JSON.parse(String(sh.getRange(row, DP.details).getValue() || "[]")); } catch (e) { items = []; }
  sh.deleteRow(row);
  var restored = items.length > 0 && countsForStock_(created);
  if (restored) { withScriptLock_(function () { addOrdered_(stockDetails_(items), -1); }); } // give the stock back
  return { success: true, stockUpdated: restored };
}

// ---------- Delivery planner: website orders from the "Orders" sheet (read-only) ----------
// The planner reads the Orders sheet; it never writes to it. Street assignments made by hand in the planner are kept in
// their own small sheet, "Delivery Street Map" (Order No | Street | Zone | Updated At).
var STREET_MAP_SHEET = "Delivery Street Map";
var TA_MONTHS = ["ஜனவரி", "பிப்ரவரி", "மார்ச்", "ஏப்ரல்", "மே", "ஜூன்", "ஜூலை", "ஆகஸ்ட்", "செப்டம்பர்", "அக்டோபர்", "நவம்பர்", "டிசம்பர்"];
var EN_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function isoDay_(y, m, d) {
  var t = new Date(Date.UTC(y, m - 1, d));
  if (isNaN(t.getTime()) || t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) { return ""; }
  return y + "-" + ("0" + m).slice(-2) + "-" + ("0" + d).slice(-2);
}

// The "Delivery" column holds the date as text, e.g. "ஞாயிற்றுக்கிழமை, 13 டிசம்பர் 2026" or "Sunday, 13 December 2026" -> "2026-12-13".
// If it cannot be read, the delivery Sunday is the first Sunday after the day the order was created.
function orderDeliveryDate_(deliveryText, created) {
  if (deliveryText instanceof Date) { return dayKey_(deliveryText); }
  var s = String(deliveryText === null || deliveryText === undefined ? "" : deliveryText).toLowerCase();
  var m = /(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) { var iso = isoDay_(Number(m[1]), Number(m[2]), Number(m[3])); if (iso) { return iso; } }
  var nums = s.match(/\d+/g) || [], day = 0, year = 0, month = 0, i, j;
  nums.forEach(function (n) { if (n.length === 4 && !year) { year = Number(n); } else if (n.length <= 2 && !day) { day = Number(n); } });
  for (i = 0; i < 12 && !month; i++) {
    if (s.indexOf(TA_MONTHS[i]) !== -1) { month = i + 1; }
    else if (new RegExp("(^|[^a-z])" + EN_MONTHS[i]).test(s)) { month = i + 1; }
  }
  if (day && month && year) { var d1 = isoDay_(year, month, day); if (d1) { return d1; } }
  var c = created instanceof Date ? dayKey_(created) : String(created || "").trim();
  var cm = /^(\d{4})-(\d{2})-(\d{2})/.exec(c);
  if (!cm && c) { var t = Date.parse(c); if (!isNaN(t)) { cm = /^(\d{4})-(\d{2})-(\d{2})/.exec(Utilities.formatDate(new Date(t), ANALYTICS_TZ, "yyyy-MM-dd")); } }
  if (!cm) { return ""; }
  var base = new Date(Date.UTC(Number(cm[1]), Number(cm[2]) - 1, Number(cm[3])));
  var add = (7 - base.getUTCDay()) % 7 || 7;
  base = new Date(base.getTime() + add * 86400000);
  return isoDay_(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate());
}

function paymentOf_(status) {
  var s = String(status || "");
  if (/கேஷ்|கேஸ்|cash|\bcod\b|on\s*delivery|டெலிவரியில்/i.test(s)) { return "COD"; }
  if (/செலுத்தப்பட்டது|paid|gpay|google\s*pay|phonepe|upi|online/i.test(s)) { return "Paid"; }
  return "";
}

function streetMapSheet_(create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(STREET_MAP_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(STREET_MAP_SHEET);
    sh.getRange(1, 1, 1, 4).setValues([["Order No", "Street", "Zone", "Updated At"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}
function streetOverrides_() {
  var sh = streetMapSheet_(false), out = {};
  if (!sh || sh.getLastRow() < 2) { return out; }
  sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues().forEach(function (r) {
    if (String(r[0]) !== "") { out[String(r[0])] = { street: String(r[1]), zone: String(r[2]) }; }
  });
  return out;
}

// ---------- Delivery planner: supplier bill (what was actually received and paid for, per delivery date) ----------
// One row per delivery date in the sheet "Supplier Purchases": Date | Items (JSON) | Total | Saved At | Saved By. Admin only.
var SUPPLIER_SHEET = "Supplier Purchases";
function supplierSheet_(create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SUPPLIER_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(SUPPLIER_SHEET);
    sh.getRange(1, 1, 1, 5).setValues([["Delivery Date", "Items (JSON)", "Total", "Saved At", "Saved By"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}
function supplierDate_(v) {
  var t = String(v || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) { return ""; }
  var x = new Date(t + "T00:00:00Z");
  return isNaN(x.getTime()) || x.toISOString().substring(0, 10) !== t ? "" : t;
}
function deliverySupplierGet_(d) {
  var date = supplierDate_(d.date);
  if (!date) { return { success: false, error: "Delivery date is not valid." }; }
  var sh = supplierSheet_(false);
  if (!sh || sh.getLastRow() < 2) { return { success: true, saved: false, lastPrices: {} }; }
  // starting prices: from the most recently saved bill (the last row of the sheet)
  var lastPrices = {};
  try {
    JSON.parse(String(sh.getRange(sh.getLastRow(), 2).getValue() || "[]")).forEach(function (r) { if (r && !r.custom && r.key && Number(r.price) > 0) { lastPrices[String(r.key)] = Number(r.price); } });
  } catch (e) { lastPrices = {}; }
  var row = findRow_(sh, 1, lastRowInCol_(sh, 1), date);
  if (!row) { return { success: true, saved: false, lastPrices: lastPrices }; }
  var v = sh.getRange(row, 1, 1, 5).getValues()[0], rows = [];
  try { rows = JSON.parse(v[1] || "[]"); } catch (e) { rows = []; }
  return { success: true, saved: true, rows: rows, lastPrices: lastPrices, total: Number(v[2]) || 0, savedAt: String(v[3]), savedBy: String(v[4]) };
}
function deliverySupplierSave_(d) {
  var date = supplierDate_(d.date);
  if (!date) { return { success: false, error: "Delivery date is not valid." }; }
  var list = Array.isArray(d.rows) ? d.rows.slice(0, 60) : [], rows = [], total = 0;
  list.forEach(function (r) {
    var qty = Math.round(Number(r && r.qty) * 1000) / 1000, price = Math.round(Number(r && r.price) * 100) / 100;
    var ord = Math.round(Number(r && r.ordered) * 1000) / 1000;
    if (!(qty >= 0 && qty < 100000) || !(price >= 0 && price < 1000000)) { return; }
    var amount = Math.round(qty * price * 100) / 100;
    total = Math.round((total + amount) * 100) / 100;
    rows.push({ key: clean_(r.key, 40), name: clean_(r.name, 80), unit: r.unit === "pc" ? "pc" : "kg", ordered: ordered_(ord), qty: qty, price: price, amount: amount, custom: !!r.custom });
  });
  function ordered_(n) { return n >= 0 && n < 100000 ? n : 0; }
  var sh = supplierSheet_(true), last = lastRowInCol_(sh, 1), row = findRow_(sh, 1, last, date);
  var now = Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyyy-MM-dd HH:mm:ss");
  var target = row || Math.max(last, 1) + 1;
  ensureRows_(sh, target);
  var rng = sh.getRange(target, 1, 1, 5);
  rng.setNumberFormats([["@", "@", "0.00", "@", "@"]]);
  rng.setValues([[date, JSON.stringify(rows), total, now, USER_NAME_ || "admin"]]);
  return { success: true, total: total, savedAt: now };
}

// ---------- Delivery planner: expenses of one delivery date (admin) ----------
// Typed in by hand in the Cash flow tab: delivery person's salary, packing charge, petrol and one free "other" item.
// One row per delivery date in the sheet "Delivery Expenses"; the planner subtracts them (with the supplier bill) from the sales.
var EXPENSE_SHEET = "Delivery Expenses";
function expenseSheet_(create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(EXPENSE_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(EXPENSE_SHEET);
    sh.getRange(1, 1, 1, 9).setValues([["Delivery Date", "Salary", "Packing", "Petrol", "Other", "Other Note", "Total", "Saved At", "Saved By"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}
function deliveryExpenseGet_(d) {
  var date = supplierDate_(d.date);
  if (!date) { return { success: false, error: "Delivery date is not valid." }; }
  var sh = expenseSheet_(false);
  if (!sh || sh.getLastRow() < 2) { return { success: true, saved: false }; }
  var row = findRow_(sh, 1, lastRowInCol_(sh, 1), date);
  if (!row) { return { success: true, saved: false }; }
  var v = sh.getRange(row, 1, 1, 9).getValues()[0];
  return { success: true, saved: true, salary: Number(v[1]) || 0, packing: Number(v[2]) || 0, petrol: Number(v[3]) || 0, other: Number(v[4]) || 0, otherNote: String(v[5] || ""), total: Number(v[6]) || 0, savedAt: String(v[7]) };
}
function deliveryExpenseSave_(d) {
  var date = supplierDate_(d.date);
  if (!date) { return { success: false, error: "Delivery date is not valid." }; }
  function amt(x) { var n = Math.round(Number(x) * 100) / 100; return n >= 0 && n < 10000000 ? n : NaN; }
  var salary = amt(d.salary || 0), packing = amt(d.packing || 0), petrol = amt(d.petrol || 0), other = amt(d.other || 0);
  if (isNaN(salary) || isNaN(packing) || isNaN(petrol) || isNaN(other)) { return { success: false, error: "Enter valid amounts (0 or more)." }; }
  var total = Math.round((salary + packing + petrol + other) * 100) / 100;
  var sh = expenseSheet_(true), last = lastRowInCol_(sh, 1), row = findRow_(sh, 1, last, date);
  var now = Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyyy-MM-dd HH:mm:ss");
  var target = row || Math.max(last, 1) + 1;
  ensureRows_(sh, target);
  var rng = sh.getRange(target, 1, 1, 9);
  rng.setNumberFormats([["@", "0.00", "0.00", "0.00", "0.00", "@", "0.00", "@", "@"]]);
  rng.setValues([[date, salary, packing, petrol, other, clean_(d.otherNote, 60), total, now, USER_NAME_ || "admin"]]);
  return { success: true, total: total, savedAt: now };
}

// ---------- Delivery planner: moving an order to another delivery week ----------
// Hand-entered orders: the "Delivery Date" cell of the "Delivery" sheet is changed. Website orders: the Orders sheet is never changed;
// the new date is kept in the sheet "Delivery Date Moves" (Order No | Delivery Date | Updated At) and replaces the order's own delivery
// date in the planner. An empty date removes the move (back to the original date). Admin only.
var MOVES_SHEET = "Delivery Date Moves";
function movesSheet_(create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(MOVES_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(MOVES_SHEET);
    sh.getRange(1, 1, 1, 3).setValues([["Order No", "Delivery Date", "Updated At"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}
function orderMoves_() {
  var sh = movesSheet_(false), out = {};
  if (!sh || sh.getLastRow() < 2) { return out; }
  sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) {
    var k = String(r[0]), v = r[1] instanceof Date ? dayKey_(r[1]) : String(r[1]).substring(0, 10);
    if (k !== "" && /^\d{4}-\d{2}-\d{2}$/.test(v)) { out[k] = v; }
  });
  return out;
}
function deliveryReschedule_(d) {
  var date = String(d.date || "");
  var wantClear = date === "";
  if (!wantClear) {
    var t = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + "T00:00:00Z") : null;
    if (!t || isNaN(t.getTime()) || t.toISOString().substring(0, 10) !== date) { return { success: false, error: "Delivery date is not valid." }; }
    if (date < Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyyy-MM-dd")) { return { success: false, error: "Choose today or a later date." }; }
  }
  var now = Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyyy-MM-dd HH:mm:ss");
  if (d.id) {   // a hand-entered order
    if (wantClear) { return { success: false, error: "Delivery date is not valid." }; }
    var sh = deliverySheet_(), row = findRow_(sh, DP.id, lastRowInCol_(sh, DP.id), String(d.id));
    if (!row) { return { success: false, error: "not_found" }; }
    sh.getRange(row, DP.date).setNumberFormat("@").setValue(date);
    sh.getRange(row, DP.updated).setNumberFormat("@").setValue(now);
    return { success: true, date: date };
  }
  var id = clean_(d.orderId, 60);
  if (!id) { return { success: false, error: "Order number is required." }; }
  var osh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ORDERS_SHEET);
  var ocols = osh && osh.getLastRow() > 1 ? ordersColumns_(osh, true) : {};
  if (!ocols.orderId || !findRow_(osh, ocols.orderId, osh.getLastRow(), id)) { return { success: false, error: "not_found" }; }
  var ms = movesSheet_(!wantClear);
  if (!ms) { return { success: true, date: "" }; }
  var last = lastRowInCol_(ms, 1), mrow = findRow_(ms, 1, last, id);
  if (wantClear) { if (mrow) { ms.deleteRow(mrow); } return { success: true, date: "" }; }
  var target = mrow || Math.max(last, 1) + 1;
  ensureRows_(ms, target);
  var rng = ms.getRange(target, 1, 1, 3);
  rng.setNumberFormats([["@", "@", "@"]]);
  rng.setValues([[id, date, now]]);
  return { success: true, date: date };
}

// ---------- Delivery planner: deleting website orders ----------
// A website order is never removed from the Orders sheet (stock counts, weekly limits and analytics stay as they were). "Delete" only
// hides it from the planner: its number is written to the sheet "Delivery Deleted Orders" (Order No | Deleted At | Deleted By).
// The admin can bring it back with Restore (the row is removed). Salesmen never see deleted orders.
var DELETED_SHEET = "Delivery Deleted Orders";
function deletedSheet_(create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(DELETED_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(DELETED_SHEET);
    sh.getRange(1, 1, 1, 3).setValues([["Order No", "Deleted At", "Deleted By"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}
function deletedOrders_() {
  var sh = deletedSheet_(false), out = {};
  if (!sh || sh.getLastRow() < 2) { return out; }
  sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(function (r) { if (String(r[0]) !== "") { out[String(r[0])] = 1; } });
  return out;
}
function deliveryOrderDelete_(d) {
  var id = clean_(d.orderId, 60);
  if (!id) { return { success: false, error: "Order number is required." }; }
  var osh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ORDERS_SHEET);
  var ocols = osh && osh.getLastRow() > 1 ? ordersColumns_(osh, true) : {};
  if (!ocols.orderId || !findRow_(osh, ocols.orderId, osh.getLastRow(), id)) { return { success: false, error: "not_found" }; }
  var sh = deletedSheet_(true), last = lastRowInCol_(sh, 1);
  if (findRow_(sh, 1, last, id)) { return { success: true }; }
  var now = Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyyy-MM-dd HH:mm:ss");
  var target = Math.max(last, 1) + 1;
  ensureRows_(sh, target);
  var rng = sh.getRange(target, 1, 1, 3);
  rng.setNumberFormats([["@", "@", "@"]]);
  rng.setValues([[id, now, USER_NAME_ || "admin"]]);
  return { success: true };
}
// Delete forever (admin): only an order that is already in "Delivery Deleted Orders". Its row is removed from the Orders sheet and every
// planner record of it (edit, street, date move, payment, deleted mark) is cleared. If it was counted in this week's stock, it is taken out.
function deliveryOrderPurge_(d) {
  var id = clean_(d.orderId, 60);
  if (!id) { return { success: false, error: "Order number is required." }; }
  var dsh = deletedSheet_(false), drow = dsh ? findRow_(dsh, 1, lastRowInCol_(dsh, 1), id) : 0;
  if (!drow) { return { success: false, error: "not_deleted" }; }
  var osh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ORDERS_SHEET);
  var ocols = osh && osh.getLastRow() > 1 ? ordersColumns_(osh, true) : {};
  var orow = ocols.orderId ? findRow_(osh, ocols.orderId, osh.getLastRow(), id) : 0;
  var stockFixed = false;
  if (orow) {
    var rowVals = osh.getRange(orow, 1, 1, osh.getLastColumn()).getValues()[0];
    var counted = !(ocols.status && isPending_(rowVals[ocols.status - 1])) && ocols.time && countsForStock_(rowVals[ocols.time - 1]);
    if (counted && ocols.itemDetails) {
      var det = []; try { det = JSON.parse(rowVals[ocols.itemDetails - 1] || "[]"); } catch (e) { det = []; }
      if (det.length) { withScriptLock_(function () { addOrdered_(det, -1); }); stockFixed = true; }
    }
    osh.deleteRow(orow);
  }
  function drop(sh, key) { if (!sh) { return; } var r = findRow_(sh, 1, lastRowInCol_(sh, 1), key); if (r) { sh.deleteRow(r); } }
  drop(editsSheet_(false), id); drop(streetMapSheet_(false), id); drop(movesSheet_(false), id);
  var ps = paySheet_(false); drop(ps, "W" + id); drop(ps, "DLV:W" + id);
  dsh.deleteRow(findRow_(dsh, 1, lastRowInCol_(dsh, 1), id));
  return { success: true, stockUpdated: stockFixed };
}
function deliveryOrderRestore_(d) {
  var sh = deletedSheet_(false);
  if (!sh) { return { success: true }; }
  var row = findRow_(sh, 1, lastRowInCol_(sh, 1), clean_(d.orderId, 60));
  if (row) { sh.deleteRow(row); }
  return { success: true };
}

// Confirmed website orders (not "pending") for one delivery date, plus every delivery date that has orders
function deliveryOrders_(d) {
  var want = String(d.date || "");
  var out = { success: true, orders: [], dates: [], overrides: streetOverrides_(), edits: orderEdits_() };
  var moves = orderMoves_();
  var gone = deletedOrders_(), isAdmin = ROLE_ !== "rep";   // deleted orders: hidden for everyone; the admin gets them in "deleted" to restore
  if (isAdmin) { out.deleted = []; }
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ORDERS_SHEET);
  if (!sh || sh.getLastRow() < 2) { return out; }
  var cols = ordersColumns_(sh, true), counts = {};
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
  function cell(r, k, max) { return cols[k] ? clean_(r[cols[k] - 1], max || 600) : ""; }
  rows.forEach(function (r, ri) {
    var id = cols.orderId ? String(r[cols.orderId - 1]).trim() : "";
    if (!id) { return; }
    if (cols.status && isPending_(r[cols.status - 1])) { return; }
    var day = moves[id] || orderDeliveryDate_(cols.delivery ? r[cols.delivery - 1] : "", cols.time ? r[cols.time - 1] : "");
    var isGone = !!gone[String(id)];
    if (day && !isGone) { counts[day] = (counts[day] || 0) + 1; }
    if (!want || day !== want) { return; }
    if (isGone) {
      if (isAdmin) { out.deleted.push({ orderId: clean_(id, 60), name: cell(r, "name", 80), mobile: cell(r, "mobile", 20), total: Number(String(cols.total ? r[cols.total - 1] : 0).replace(/[^\d.]/g, "")) || 0, payment: paymentOf_(cols.status ? r[cols.status - 1] : "") }); }
      return;
    }
    var items = cols.items ? String(r[cols.items - 1]).replace(/\r/g, "").split("\n").map(function (l) { return clean_(l, 200); }).filter(String) : [];
    var details = [];
    try { details = JSON.parse(cols.itemDetails ? r[cols.itemDetails - 1] || "[]" : "[]"); } catch (e) { details = []; }
    details = (details instanceof Array ? details : []).slice(0, 40).map(function (it) { return { id: clean_(it.id, 40), name: clean_(it.name, 80), quantity: Number(it.quantity) || 0 }; });
    out.orders.push({
      orderId: clean_(id, 60), status: cell(r, "status", 60), payment: paymentOf_(cols.status ? r[cols.status - 1] : ""),
      createdAt: cols.time ? (r[cols.time - 1] instanceof Date ? Utilities.formatDate(r[cols.time - 1], ANALYTICS_TZ, "yyyy-MM-dd HH:mm:ss") : clean_(r[cols.time - 1], 40)) : "",
      name: cell(r, "name", 80), mobile: cell(r, "mobile", 20), alt: cell(r, "alt", 20), address: cell(r, "address", 400),
      area: cell(r, "area", 80), landmark: cell(r, "landmark", 600), notes: cell(r, "notes", 400), navLink: mapLinkInRow_(r, cols.navLink, richLinks_(sh, ri + 2, r.length)),
      items: items, itemDetails: details, homePickup: /^(yes|y|true)/i.test(cell(r, "homePickup", 10)),
      total: Number(String(cols.total ? r[cols.total - 1] : 0).replace(/[^\d.]/g, "")) || 0, deliveryDate: day, moved: !!moves[id]
    });
  });
  out.dates = Object.keys(counts).sort().reverse().map(function (k) { return { date: k, count: counts[k] }; });
  return out;
}

// Saves (or clears, when street is empty) a hand-made street assignment for one website order
function deliveryAssign_(d) {
  var id = clean_(d.orderId, 60), street = clean_(d.street, 80), zone = String(d.zone || "");
  if (!id) { return { success: false, error: "Order number is required." }; }
  if (street && DELIVERY_ZONES.indexOf(zone) < 0) { return { success: false, error: "Zone is not valid." }; }
  var sh = streetMapSheet_(true), last = lastRowInCol_(sh, 1), row = findRow_(sh, 1, last, id);
  if (!street) { if (row) { sh.deleteRow(row); } return { success: true }; }
  var now = Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyyy-MM-dd HH:mm:ss");
  var target = row || Math.max(last, 1) + 1;
  ensureRows_(sh, target);
  var rng = sh.getRange(target, 1, 1, 4);
  rng.setNumberFormats([["@", "@", "@", "@"]]);
  rng.setValues([[id, street, zone, now]]);
  return { success: true };
}

// ---------- Delivery planner: edits of website orders ----------
// Editing a website order in the planner never changes the Orders sheet (stock counts and payment records stay as they
// were). The edited version is kept in the sheet "Delivery Order Edits" (Order No | Edited Entry (JSON) | Updated At)
// and is shown in the planner instead of the original. Delete the row (or press "Original" in the planner) to undo.
var EDITS_SHEET = "Delivery Order Edits";
function editsSheet_(create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(EDITS_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(EDITS_SHEET);
    sh.getRange(1, 1, 1, 3).setValues([["Order No", "Edited Entry (JSON)", "Updated At"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}
function orderEdits_() {
  var sh = editsSheet_(false), out = {};
  if (!sh || sh.getLastRow() < 2) { return out; }
  sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) {
    if (String(r[0]) === "") { return; }
    try { out[String(r[0])] = JSON.parse(String(r[1])); } catch (e) { /* ignore a damaged row */ }
  });
  return out;
}

// Saves (or replaces) the edited version of one website order
function deliveryOrderEdit_(d) {
  var id = clean_(d.orderId, 60);
  if (!id) { return { success: false, error: "Order number is required." }; }
  var osh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ORDERS_SHEET);
  var ocols = osh && osh.getLastRow() > 1 ? ordersColumns_(osh, true) : {};
  if (!ocols.orderId || !findRow_(osh, ocols.orderId, osh.getLastRow(), id)) { return { success: false, error: "not_found" }; }
  var v = deliveryValid_({ entry: d.entry });
  if (v.error) { return { success: false, error: v.error }; }
  var x = v.ok;
  var saved = { name: x.name, mobile: x.mobile, address: x.address, street: x.street, zone: x.zone, homePickup: x.zone === HOME_PICKUP,
    items: x.items, subtotal: x.subtotal, deliveryCharge: x.charge, total: x.total, payment: x.payment, addOn: x.addOn };
  var sh = editsSheet_(true), last = lastRowInCol_(sh, 1), row = findRow_(sh, 1, last, id);
  var now = Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyyy-MM-dd HH:mm:ss");
  var target = row || Math.max(last, 1) + 1;
  ensureRows_(sh, target);
  var rng = sh.getRange(target, 1, 1, 3);
  rng.setNumberFormats([["@", "@", "@"]]);
  rng.setValues([[id, JSON.stringify(saved), now]]);
  return { success: true };
}

// Back to the original website order
function deliveryOrderReset_(d) {
  var sh = editsSheet_(false);
  if (!sh) { return { success: true }; }
  var row = findRow_(sh, 1, lastRowInCol_(sh, 1), clean_(d.orderId, 60));
  if (row) { sh.deleteRow(row); }
  return { success: true };
}

// ---------- Delivery planner: payment status set by the delivery person ----------
// Sheet "Delivery Payments" (Entry ID | Status | Updated At). Entry ID = the planner's order id ("W" + order no for website
// orders). Status is one of GPAY-PENDING, GPAY-PAID, CASH-PENDING, CASH-PAID. It never changes the Orders sheet; orders paid on
// the website before delivery are shown as "paid before delivery" by the planner without a row here.
var PAYSTATUS_SHEET = "Delivery Payments";
var PAY_STATUSES = ["GPAY-PENDING", "GPAY-PAID", "CASH-PENDING", "CASH-PAID"];
function paySheet_(create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(PAYSTATUS_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(PAYSTATUS_SHEET);
    sh.getRange(1, 1, 1, 3).setValues([["Entry ID", "Status", "Updated At"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}
var UND_REASONS = ["UND-PHONE", "UND-DOOR", "UND-LOCATION"]; // Phone Un Answered, Door Not Opened, Location Not Clear
function deliveryPayList_(d) {
  var sh = paySheet_(false), out = {};
  if (sh && sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) {
      var id = String(r[0]), st = String(r[1]);
      if (id !== "" && (PAY_STATUSES.indexOf(st) >= 0 || (id.indexOf("DLV:") === 0 && st === "DELIVERED") || (id.indexOf("UND:") === 0 && UND_REASONS.indexOf(st) >= 0))) { out[id] = st; }
    });
  }
  return { success: true, statuses: out };
}
function deliveryPaySet_(d) {
  var id = clean_(d.id, 60), st = String(d.status || "");
  if (!id) { return { success: false, error: "Order is required." }; }
  // "" clears a flag (Undo). Ids starting with "DLV:" hold the "delivered" flag; every other id holds a payment status.
  var isDel = id.indexOf("DLV:") === 0, isUnd = id.indexOf("UND:") === 0; // "UND:" ids hold the reason an order could not be delivered
  if (st !== "" && !(isDel ? st === "DELIVERED" : isUnd ? UND_REASONS.indexOf(st) >= 0 : PAY_STATUSES.indexOf(st) >= 0)) { return { success: false, error: "invalid_status" }; }
  if (ZONES_ALLOWED_) {   // a salesman cannot change the status of a hand-entered order of another zone
    var plan = deliverySheet_(), pl = lastRowInCol_(plan, DP.id), pr = pl >= 2 ? findRow_(plan, DP.id, pl, id.replace(/^(DLV|UND):/, "")) : 0;
    if (pr && !zoneOk_(String(plan.getRange(pr, DP.zone).getValue()))) { return { success: false, error: "forbidden" }; }
  }
  var sh = paySheet_(true), last = lastRowInCol_(sh, 1), row = findRow_(sh, 1, last, id);
  var now = Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyyy-MM-dd HH:mm:ss");
  var target = row || Math.max(last, 1) + 1;
  ensureRows_(sh, target);
  var rng = sh.getRange(target, 1, 1, 3);
  rng.setNumberFormats([["@", "@", "@"]]);
  rng.setValues([[id, st, now]]);
  return { success: true, status: st };
}

// ---------- Delivery planner: street pins placed on the map ----------
// Sheet "Delivery Map Pins" (Street | X | Y | Updated At). X / Y are pixels on the planner's map picture (2296 x 1623).
// A street without a row here uses the default position built into the planner. It never touches Orders / Products.
var PINS_SHEET = "Delivery Map Pins";
function pinsSheet_(create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(PINS_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(PINS_SHEET);
    sh.getRange(1, 1, 1, 4).setValues([["Street", "X", "Y", "Updated At"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}
function deliveryPinsList_(d) {
  var sh = pinsSheet_(false), out = {};
  if (sh && sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues().forEach(function (r) {
      var st = String(r[0]), x = Number(r[1]), y = Number(r[2]);
      if (st && isFinite(x) && isFinite(y)) { out[st] = { x: x, y: y }; }
    });
  }
  return { success: true, pins: out };
}
function deliveryPinSet_(d) {
  var st = clean_(d.street, 80), x = Number(d.x), y = Number(d.y);
  if (!st) { return { success: false, error: "Street is required." }; }
  if (!isFinite(x) || !isFinite(y) || x < 0 || y < 0 || x > 2296 || y > 1623) { return { success: false, error: "invalid_position" }; }
  var sh = pinsSheet_(true), last = lastRowInCol_(sh, 1), row = findRow_(sh, 1, last, st);
  var now = Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyyy-MM-dd HH:mm:ss");
  var target = row || Math.max(last, 1) + 1;
  ensureRows_(sh, target);
  var rng = sh.getRange(target, 1, 1, 4);
  rng.setNumberFormats([["@", "0", "0", "@"]]);
  rng.setValues([[st, Math.round(x), Math.round(y), now]]);
  return { success: true };
}
function deliveryPinDelete_(d) {
  var st = clean_(d.street, 80), sh = pinsSheet_(false);
  if (!st || !sh) { return { success: true }; }
  var row = findRow_(sh, 1, lastRowInCol_(sh, 1), st);
  if (row) { sh.deleteRow(row); }
  return { success: true };
}

// ---------- Customers: search box in the planner + "first order?" check for the website ----------
function last10_(v) { return String(v === null || v === undefined ? "" : v).replace(/\D/g, "").slice(-10); }
// Every customer seen in the Orders sheet and the Delivery Plan sheet (newest first), one per mobile + name. Read-only.
function deliveryCustomers_(d) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), seen = {}, out = [];
  function add(c) {
    var m = last10_(c.mobile), key = m + "|" + String(c.name).toLowerCase().trim();
    if (!/^[6-9]\d{9}$/.test(m) || !String(c.name).trim() || seen[key]) { return; }
    seen[key] = 1; c.mobile = m; out.push(c);
  }
  var dsh = ss.getSheetByName(DELIVERY_SHEET);
  if (dsh && dsh.getLastRow() > 1) {
    var drows = dsh.getRange(2, 1, dsh.getLastRow() - 1, DELIVERY_HEADERS.length).getValues();
    for (var i = drows.length - 1; i >= 0 && out.length < 3000; i--) {
      var r = drows[i];
      if (String(r[0]) === "") { continue; }
      add({ name: clean_(r[DP.name - 1], 80), mobile: r[DP.mobile - 1], address: clean_(r[DP.address - 1], 300), street: clean_(r[DP.street - 1], 80), alt: "", area: "", landmark: "", navLink: "" });
    }
  }
  var sh = ss.getSheetByName(ORDERS_SHEET);
  if (sh && sh.getLastRow() > 1) {
    var cols = ordersColumns_(sh, true), rows = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
    var cell = function (r, k, max) { return cols[k] ? clean_(r[cols[k] - 1], max || 300) : ""; };
    for (var j = rows.length - 1; j >= 0 && out.length < 3000; j--) {
      var o = rows[j];
      add({ name: cell(o, "name", 80), mobile: cols.mobile ? o[cols.mobile - 1] : "", alt: cell(o, "alt", 20), address: cell(o, "address", 300), area: cell(o, "area", 80), landmark: cell(o, "landmark", 300), street: "", navLink: mapLinkInRow_(o, cols.navLink) });
    }
  }
  return { success: true, customers: out };
}
// true when this mobile number appears in the Orders or Delivery Plan sheet (the website only receives yes / no)
function customerKnown_(mobile) {
  var m = last10_(mobile), ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ORDERS_SHEET);
  if (sh && sh.getLastRow() > 1) {
    var cols = ordersColumns_(sh, true);
    if (cols.mobile) {
      var v = sh.getRange(2, cols.mobile, sh.getLastRow() - 1, 1).getValues();
      for (var i = 0; i < v.length; i++) { if (last10_(v[i][0]) === m) { return true; } }
    }
  }
  var dsh = ss.getSheetByName(DELIVERY_SHEET);
  if (dsh && dsh.getLastRow() > 1) {
    var dv = dsh.getRange(2, DP.mobile, dsh.getLastRow() - 1, 1).getValues();
    for (var k = 0; k < dv.length; k++) { if (last10_(dv[k][0]) === m) { return true; } }
  }
  return false;
}

// ---------- Store closure ("Close the store" switch in the Delivery Planner) ----------
// Kept in Script Properties as {closed, date, message}. The store is closed for every delivery date up to and including `date`,
// so it re-opens by itself once the next delivery date is later than the chosen date.
var STORE_PROP = "STORE_CLOSURE";
function storeClosure_() {
  try {
    var c = JSON.parse(PropertiesService.getScriptProperties().getProperty(STORE_PROP) || "null");
    if (c && c.closed && /^\d{4}-\d{2}-\d{2}$/.test(String(c.date))) { return { closed: true, date: String(c.date), message: String(c.message || "") }; }
  } catch (e) { /* treat as open */ }
  return { closed: false, date: "", message: "" };
}
// Next Sunday (the next delivery day) as YYYY-MM-DD, in Indian time - same rule as the website
function nextDeliveryISO_() {
  var ist = new Date(Date.now() + 19800000);
  var add = (7 - ist.getUTCDay()) % 7 || 7;
  var d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + add));
  return d.toISOString().substring(0, 10);
}
// The delivery week a SALESMAN works on: this week's orders until the delivery window reopens (Sunday 12 noon, Indian time).
// On a Sunday morning that is today's Sunday (the orders being delivered now); at any other time it is the normal delivery date.
function currentDeliveryISO_() {
  var ist = new Date(Date.now() + 19800000);
  if (ist.getUTCDay() === 0 && ist.getUTCHours() < 12) { return ist.toISOString().substring(0, 10); }
  return effectiveDeliveryISO_();
}
// The delivery date orders are really going out on: the special delivery date when one is set, else the next Sunday
function effectiveDeliveryISO_() { var n = deliveryNotice_(); return n.date || nextDeliveryISO_(); }
function storeIsClosed_() {
  var c = storeClosure_();
  return c.closed && effectiveDeliveryISO_() <= c.date;
}
// "Special delivery date": the store is open, but orders can only be delivered on a later date (a function / event).
// Kept as {date, message}; it applies until that date has passed. The website tells the customer before they order.
var NOTICE_PROP = "DELIVERY_NOTICE";
function deliveryNotice_() {
  try {
    var n = JSON.parse(PropertiesService.getScriptProperties().getProperty(NOTICE_PROP) || "null");
    if (n && /^\d{4}-\d{2}-\d{2}$/.test(String(n.date)) && String(n.date) >= nextDeliveryISO_()) { return { date: String(n.date), message: String(n.message || "") }; }
  } catch (e) { /* none */ }
  return { date: "", message: "" };
}
function storeStatus_(d) {
  var c = storeClosure_(), n = deliveryNotice_();
  return { success: true, closed: c.closed, date: c.date, message: c.message, active: c.closed && effectiveDeliveryISO_() <= c.date, nextDelivery: effectiveDeliveryISO_(), currentDelivery: currentDeliveryISO_(), normalDelivery: nextDeliveryISO_(), noticeDate: n.date, noticeMessage: n.message };
}
function deliveryNoticeSet_(d) {
  var props = PropertiesService.getScriptProperties(), date = String(d.date || "");
  if (!date) { props.deleteProperty(NOTICE_PROP); return storeStatus_(); }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < nextDeliveryISO_()) { return { success: false, error: "invalid_date" }; }
  props.setProperty(NOTICE_PROP, JSON.stringify({ date: date, message: clean_(d.message, 300) }));
  return storeStatus_();
}

// ---------- Street codes shown on the map buttons (editable in the planner) ----------
var CODES_PROP = "STREET_CODES";
function streetCodes_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(CODES_PROP) || "{}") || {}; } catch (e) { return {}; } }
function deliveryCodesList_(d) { return { success: true, codes: streetCodes_() }; }
function deliveryCodeSet_(d) {
  var st = clean_(d.street, 80), code = clean_(d.code, 6).toUpperCase();
  if (!st) { return { success: false, error: "Street is required." }; }
  var all = streetCodes_();
  if (code) { all[st] = code; } else { delete all[st]; }
  PropertiesService.getScriptProperties().setProperty(CODES_PROP, JSON.stringify(all));
  return { success: true, codes: all };
}
function storeSet_(d) {
  var props = PropertiesService.getScriptProperties();
  if (!d.closed) { props.deleteProperty(STORE_PROP); return storeStatus_(); }
  var date = String(d.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { return { success: false, error: "invalid_date" }; }
  props.setProperty(STORE_PROP, JSON.stringify({ closed: true, date: date, message: clean_(d.message, 300) }));
  return storeStatus_();
}

// ---------- One active device per login ----------
// A login ("delivery-login") is refused while the same login ("admin" or "rep") is in use on another device. It is in use until that
// device signs out ("delivery-logout", also sent when the page is closed) or has been silent for SESSION_IDLE_MIN minutes (the planner
// asks the server every 30 seconds while it is open). The device that holds the session sends its session id with the password to
// resume it, e.g. after a refresh. The admin can release the salesman's login ("delivery-session-reset").
var SESSION_IDLE_MIN = 2;
function sessionLogin_(d) {
  var props = PropertiesService.getScriptProperties(), now = Date.now(), sk = sessId_();
  var cur = props.getProperty("SESSION_" + sk), seen = Number(props.getProperty("SEEN_" + sk)) || 0;
  var mine = cur && d.sid && safeEq_(String(d.sid), String(cur));
  if (cur && !mine && now - seen < SESSION_IDLE_MIN * 60000) { return { success: false, error: "login_in_use", who: USER_NAME_, wait: Math.max(1, Math.ceil((SESSION_IDLE_MIN * 60000 - (now - seen)) / 60000)) }; }
  var sid = Utilities.getUuid().replace(/-/g, "") + Math.floor(Math.random() * 1e9).toString(36);
  props.setProperty("SESSION_" + sk, sid); props.setProperty("SEEN_" + sk, String(now));
  return { success: true, role: ROLE_, name: USER_NAME_, zones: ZONES_ALLOWED_, sid: sid };
}
function sessionLogout_(d) {
  var props = PropertiesService.getScriptProperties(), sk = sessId_(), cur = props.getProperty("SESSION_" + sk);
  if (cur && d.sid && safeEq_(String(d.sid), String(cur))) { props.deleteProperty("SESSION_" + sk); props.deleteProperty("SEEN_" + sk); }
  return { success: true };
}
function sessionCheck_(d) {
  var props = PropertiesService.getScriptProperties(), sk = sessId_();
  var cur = props.getProperty("SESSION_" + sk), sid = String(d.sid || "");
  if (cur && sid && safeEq_(sid, String(cur))) {
    var now = Date.now();
    if (now - (Number(props.getProperty("SEEN_" + sk)) || 0) > 20000) { props.setProperty("SEEN_" + sk, String(now)); }   // "still here" (not written on every request)
    return null;
  }
  return { success: false, error: cur && sid ? "session_replaced" : "session_expired" };
}
// admin only: the salesmen and whether each one is logged in now
function sessionList_() {
  var props = PropertiesService.getScriptProperties(), all = props.getProperties(), out = [], now = Date.now();
  Object.keys(all).forEach(function (pn) {
    var isMan = pn.indexOf("SALESMAN_") === 0 && pn.length > 9;
    if (!isMan && pn !== "DELIVERY_KEY") { return; }
    var id = pn === "DELIVERY_KEY" ? "legacy" : pn.substring(9), seen = Number(all["SEEN_rep_" + id]) || 0;
    var clash = [];   // other logins with the same password (they could not log in)
    Object.keys(all).forEach(function (o) {
      if (o === pn || !((o.indexOf("SALESMAN_") === 0 && o.length > 9) || o === "DELIVERY_KEY") || !all[o]) { return; }
      if (String(all[o]) === String(all[pn])) { clash.push(o === "DELIVERY_KEY" ? "the old DELIVERY_KEY" : o.substring(9).replace(/_/g, " ")); }
    });
    if (all["ANALYTICS_ADMIN_KEY"] && String(all["ANALYTICS_ADMIN_KEY"]) === String(all[pn])) { clash.push("the admin key"); }
    out.push({ id: id, name: id === "legacy" ? "Salesman" : id.replace(/_/g, " "), clash: clash, zones: parseZones_(all["ZONES_" + id]), ago: seen ? Math.round((now - seen) / 60000) : null, active: !!all["SESSION_rep_" + id] && now - seen < SESSION_IDLE_MIN * 60000 });
  });
  return { success: true, salesmen: out };
}
// admin only: the zones a salesman may deliver. All zones ticked = no limit (the property is removed).
function salesmanZonesSet_(d) {
  var id = String(d.id || "").replace(/[^A-Za-z0-9_]/g, ""), props = PropertiesService.getScriptProperties();
  if (!id || (id !== "legacy" && !props.getProperty("SALESMAN_" + id))) { return { success: false, error: "unknown_action" }; }
  if (id === "legacy" && !props.getProperty("DELIVERY_KEY")) { return { success: false, error: "unknown_action" }; }
  var list = (Array.isArray(d.zones) ? d.zones : []).map(String).filter(function (z, i, a) { return DELIVERY_ZONES.indexOf(z) >= 0 && a.indexOf(z) === i; });
  if (!list.length) { return { success: false, error: "no_zone" }; }
  if (list.length === DELIVERY_ZONES.length) { props.deleteProperty("ZONES_" + id); return { success: true, zones: null }; }
  props.setProperty("ZONES_" + id, list.join(","));
  return { success: true, zones: list };
}
// admin only: lets that salesman log in again at once (e.g. his phone was lost or switched off)
function sessionReset_(d) {
  var props = PropertiesService.getScriptProperties(), id = String(d.id || "").replace(/[^A-Za-z0-9_]/g, "");
  if (!id) { return { success: false, error: "unknown_action" }; }
  props.deleteProperty("SESSION_rep_" + id); props.deleteProperty("SEEN_rep_" + id);
  return { success: true };
}

function analyticsAdmin_(d) {
  var denied = analyticsAuth_(d);
  if (denied) { return denied; }
  if (ROLE_ === "rep" && !REP_ALLOWED_[d.type]) { return { success: false, error: "forbidden" }; }
  if (ROLE_ === "rep" && d.date !== undefined) { d.date = currentDeliveryISO_(); }   // a salesman only ever works on the current week, whatever date the app asks for
  if (d.type === "delivery-login") { return sessionLogin_(d); }
  if (d.type === "delivery-logout") { return sessionLogout_(d); }
  var sess = sessionCheck_(d);   // one device per login: a newer login signs the older device out
  if (sess) { return sess; }
  switch (d.type) {
    case "analytics-stats": return analyticsStats_();
    case "analytics-reviews-list": return reviewsAdminList_(d);
    case "analytics-review-set": return reviewSetStatus_(d);
    case "analytics-review-delete": return reviewDelete_(d);
    case "analytics-export": return analyticsExport_(d);
    case "delivery-bundle": return { success: true, role: ROLE_, name: USER_NAME_, zones: ZONES_ALLOWED_, list: deliveryList_(d), orders: deliveryOrders_(d), pay: deliveryPayList_(d), pins: deliveryPinsList_(d), codes: streetCodes_() }; // one request instead of four
    case "delivery-notice-set": return deliveryNoticeSet_(d);
    case "delivery-codes-list": return deliveryCodesList_(d);
    case "delivery-code-set": return deliveryCodeSet_(d);
    case "delivery-list": return deliveryList_(d);
    case "delivery-save": return deliverySave_(d);
    case "delivery-delete": return deliveryDelete_(d);
    case "delivery-orders": return deliveryOrders_(d);
    case "delivery-assign": return deliveryAssign_(d);
    case "delivery-order-edit": return deliveryOrderEdit_(d);
    case "delivery-order-reset": return deliveryOrderReset_(d);
    case "delivery-order-delete": return deliveryOrderDelete_(d);
    case "delivery-order-purge": return deliveryOrderPurge_(d);
    case "delivery-supplier-get": return deliverySupplierGet_(d);
    case "delivery-expense-get": return deliveryExpenseGet_(d);
    case "delivery-expense-save": return deliveryExpenseSave_(d);
    case "delivery-supplier-save": return deliverySupplierSave_(d);
    case "delivery-reschedule": return deliveryReschedule_(d);
    case "delivery-order-restore": return deliveryOrderRestore_(d);
    case "delivery-pay-list": return deliveryPayList_(d);
    case "delivery-pay-set": return deliveryPaySet_(d);
    case "delivery-customers": return deliveryCustomers_(d);
    case "delivery-pins-list": return deliveryPinsList_(d);
    case "delivery-pin-set": return deliveryPinSet_(d);
    case "delivery-pin-delete": return deliveryPinDelete_(d);
    case "delivery-store-get": return storeStatus_(d);
    case "delivery-store-set": return storeSet_(d);
    case "delivery-session-reset": return sessionReset_(d);
    case "delivery-salesman-zones": return salesmanZonesSet_(d);
    case "delivery-session-list": return sessionList_();
    case "analytics-reset-today":
      if (d.confirm !== RESET_TODAY_PHRASE) { return { success: false, error: "confirmation_required" }; }
      return resetToday_();
    case "analytics-reset-all":
      if (d.confirm !== RESET_ALL_PHRASE) { return { success: false, error: "confirmation_required" }; }
      return resetAll_();
  }
  return { success: false, error: "unknown_action" };
}

// Entry point for analytics requests. Uses its own (document) lock, separate from the order lock, so website
// visits can never make an order wait. Returns null for anything that is not an analytics request.
function analyticsRoute_(e) {
  var d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return null; }
  if (!d || typeof d.type !== "string") { return null; }
  var isTrack = d.type === "pageview";
  if (!isTrack && d.type.indexOf("analytics-") !== 0 && d.type.indexOf("delivery-") !== 0) { return null; }
  // Reading never needs the lock, so several phones can load the planner at the same time without queueing.
  if (READ_ONLY_[d.type]) {
    try { return json_(analyticsAdmin_(d)); } catch (errR) { return json_({ success: false, error: lockError_(errR) }); }
  }
  var lock = LockService.getDocumentLock();
  try {
    // a page view gives up quickly (it can be skipped); an update waits its turn and, if the queue is too long, asks the app to retry
    if (isTrack) { if (!lock.tryLock(3000)) { return json_({ success: false, error: "busy" }); } } else { lock.waitLock(25000); }
    var out = isTrack ? trackVisit_(d) : analyticsAdmin_(d);
    SpreadsheetApp.flush();
    return json_(out);
  } catch (err2) {
    return json_({ success: false, error: lockError_(err2) });
  } finally {
    try { lock.releaseLock(); } catch (e3) { /* not held */ }
  }
}
var READ_ONLY_ = { "delivery-session-list": 1, "analytics-stats": 1, "analytics-reviews-list": 1, "delivery-list": 1, "delivery-orders": 1, "delivery-pay-list": 1, "delivery-customers": 1, "delivery-pins-list": 1, "delivery-store-get": 1, "delivery-bundle": 1, "delivery-codes-list": 1 };
function lockError_(err) { var m = String(err); return /lock timeout|too many simultaneous|service invoked too many/i.test(m) ? "busy" : m; }

// ---------- Customer reviews ----------
// Sheet "Reviews" (created automatically): Review No | Created At | Name | Rating | Review | Status | Street | Edit Key | Edits.
// New reviews arrive as "Pending". Only rows whose Status is "Approved" are shown on the website.
// To approve: open the Reviews sheet and choose Approved in the Status column (dropdown). Use Rejected to hide a review.
// Public (no key needed). Spam protection: hidden honeypot field, minimum fill-in time, 1 review per visitor per 10 minutes,
// a limit per hour for the whole site, duplicate text check, and links are not accepted. Nothing here touches Orders / Products.
var REVIEWS_SHEET = "Reviews";
var REVIEW_HEADERS = ["Review No", "Created At", "Name", "Rating", "Review", "Status", "Street", "Edit Key", "Edits"];   // Street is optional; Edit Key + Edits let a customer edit their own review (max 2 times) without logging in. Added after Status so older sheets keep working.
var REVIEW_STATUSES = ["Pending", "Approved", "Rejected"];
var REVIEW_MAX_TEXT = 600, REVIEW_MAX_NAME = 40, REVIEW_MAX_STREET = 60, REVIEW_MAX_EDITS = 2, REVIEW_MIN_MS = 3000;
var REVIEW_VISITOR_WINDOW = 600, REVIEW_PER_HOUR = 20, REVIEW_LIST_MAX = 150, REVIEW_CACHE_SECS = 120;

function reviewsSheet_(create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(REVIEWS_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(REVIEWS_SHEET);
    sh.getRange(1, 1, 1, REVIEW_HEADERS.length).setValues([REVIEW_HEADERS]).setFontWeight("bold").setBackground("#d9ead3");
    sh.setFrozenRows(1);
    sh.setColumnWidth(2, 130); sh.setColumnWidth(3, 130); sh.setColumnWidth(5, 420); sh.setColumnWidth(6, 100);
    sh.getRange(2, 5, sh.getMaxRows() - 1, 1).setWrap(true);
    sh.getRange(2, 6, sh.getMaxRows() - 1, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(REVIEW_STATUSES, true).setAllowInvalid(false).build());
  }
  // sheet made before the Street / Edit Key / Edits columns existed: add the missing headers
  if (sh) {
    for (var c = 7; c <= REVIEW_HEADERS.length; c++) {
      if (String(sh.getRange(1, c).getValue()).trim() === "") { sh.getRange(1, c).setValue(REVIEW_HEADERS[c - 1]).setFontWeight("bold").setBackground("#d9ead3"); sh.setColumnWidth(c, c === 7 ? 160 : 110); }
    }
  }
  return sh;
}

function reviewTranslate_(idx, to) {
  to = String(to) === "en" ? "en" : "ta";
  var n = parseInt(idx, 10), list = reviewsList_().reviews || [];
  if (!(n >= 0 && n < list.length)) return { success: false, error: "no_review" };
  var text = String(list[n].text || "");
  var key = "rt_" + to + "_" + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, text)).slice(0, 22);
  var cache = CacheService.getScriptCache(), hit = cache.get(key);
  if (hit) return { success: true, text: hit };
  var out = LanguageApp.translate(text, "", to);
  if (out) cache.put(key, out, 21600);
  return { success: true, text: out || text };
}
// Approved reviews only, newest first. Cached for a couple of minutes so many visitors do not each read the sheet.
function reviewsList_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get("rv_list");
  if (hit) { try { return JSON.parse(hit); } catch (e) { /* rebuild */ } }
  var out = { success: true, count: 0, avg: 0, dist: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 }, reviews: [] };
  var sh = reviewsSheet_(false);
  if (sh && sh.getLastRow() > 1) {
    var rows = sh.getRange(2, 1, sh.getLastRow() - 1, REVIEW_HEADERS.length).getValues();
    var sum = 0;
    for (var i = rows.length - 1; i >= 0; i--) {
      var r = rows[i];
      if (String(r[5]).trim().toLowerCase() !== "approved") { continue; }
      var rating = Math.round(Number(r[3]));
      var text = String(r[4] === null || r[4] === undefined ? "" : r[4]).trim();
      if (!(rating >= 1 && rating <= 5) || !text) { continue; }
      var when = r[1] instanceof Date ? Utilities.formatDate(r[1], ANALYTICS_TZ, "yyyy-MM-dd") : String(r[1]).substring(0, 10);
      out.count++; sum += rating; out.dist[String(rating)]++;
      if (out.reviews.length < REVIEW_LIST_MAX) { out.reviews.push({ name: String(r[2] || "").trim(), street: String(r[6] || "").trim(), rating: rating, text: text, date: when }); }
    }
    out.avg = out.count ? Math.round(sum / out.count * 10) / 10 : 0;
  }
  try { cache.put("rv_list", JSON.stringify(out), REVIEW_CACHE_SECS); } catch (e2) { /* too large: skip caching */ }
  return out;
}

function reviewHash_(text) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, text.toLowerCase().replace(/\s+/g, " "));
  return b.map(function (x) { var h = (x < 0 ? x + 256 : x).toString(16); return h.length < 2 ? "0" + h : h; }).join("");
}

function reviewSubmit_(d) {
  // Bots fill the hidden field or submit instantly: pretend it worked, save nothing.
  if (String(d.website || "") !== "" || Number(d.ms) < REVIEW_MIN_MS) { return { success: true }; }
  var rating = Math.round(Number(d.rating));
  var text = clean_(d.text, REVIEW_MAX_TEXT);
  var name = clean_(d.name, REVIEW_MAX_NAME);
  var street = clean_(d.street, REVIEW_MAX_STREET);
  if (!(rating >= 1 && rating <= 5)) { return { success: false, error: "rating_required" }; }
  if (text.length < 3) { return { success: false, error: "text_required" }; }
  if (/https?:\/\/|www\./i.test(text + " " + name + " " + street)) { return { success: false, error: "no_links" }; }
  var cache = CacheService.getScriptCache();
  var vid = /^[A-Za-z0-9_-]{8,64}$/.test(String(d.vid || "")) ? String(d.vid) : "anon";
  if (cache.get("rv_v_" + vid)) { return { success: false, error: "too_fast" }; }
  var hourKey = "rv_g_" + Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyyyMMddHH");
  var hourCount = Number(cache.get(hourKey)) || 0;
  if (hourCount >= REVIEW_PER_HOUR) { return { success: false, error: "too_fast" }; }
  var hk = "rv_d_" + reviewHash_(text);
  if (cache.get(hk)) { return { success: true }; }      // same text again: already received
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(10000)) { return { success: false, error: "busy" }; }
  var token = Utilities.getUuid().replace(/-/g, "").substring(0, 20);
  var reviewNo = "R" + Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyMMddHHmmss") + Math.floor(10 + Math.random() * 90);
  try {
    var sh = reviewsSheet_(true);
    var row = Math.max(sh.getLastRow(), 1) + 1;
    ensureRows_(sh, row);
    var stamp = Utilities.formatDate(new Date(), ANALYTICS_TZ, "yyyy-MM-dd HH:mm");
    sh.getRange(row, 1, 1, REVIEW_HEADERS.length).setValues([[reviewNo, stamp, name, rating, text, "Pending", street, token, 0]]);
    sh.getRange(row, 2).setNumberFormat("@").setValue(stamp);
    sh.getRange(row, 5).setWrap(true);
    sh.getRange(row, 6).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(REVIEW_STATUSES, true).setAllowInvalid(false).build());
    SpreadsheetApp.flush();
  } finally {
    try { lock.releaseLock(); } catch (e) { /* not held */ }
  }
  cache.put("rv_v_" + vid, "1", REVIEW_VISITOR_WINDOW);
  cache.put(hourKey, String(hourCount + 1), 3600);
  cache.put(hk, "1", 86400);
  // the customer keeps no, token in their own browser, so they can edit this review later (no login)
  return { success: true, no: reviewNo, token: token, editsLeft: REVIEW_MAX_EDITS };
}

// Admin (dashboard #admin, uses ANALYTICS_ADMIN_KEY): all reviews with their status, and approve / reject / delete.
function reviewsAdminList_(d) {
  var out = { success: true, pending: 0, reviews: [] };
  var sh = reviewsSheet_(false);
  if (!sh || sh.getLastRow() < 2) { return out; }
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, REVIEW_HEADERS.length).getValues();
  for (var i = rows.length - 1; i >= 0 && out.reviews.length < 300; i--) {
    var r = rows[i];
    if (String(r[4] === null || r[4] === undefined ? "" : r[4]).trim() === "" && String(r[0]).trim() === "") { continue; }
    var st = String(r[5] || "").trim(); var low = st.toLowerCase();
    st = low === "approved" ? "Approved" : low === "rejected" ? "Rejected" : "Pending";
    if (st === "Pending") { out.pending++; }
    out.reviews.push({
      row: i + 2, no: String(r[0]), created: r[1] instanceof Date ? Utilities.formatDate(r[1], ANALYTICS_TZ, "yyyy-MM-dd HH:mm") : String(r[1]),
      edits: Number(r[8]) || 0, name: String(r[2] || ""), street: String(r[6] || ""), rating: Math.round(Number(r[3])) || 0, text: String(r[4] === null || r[4] === undefined ? "" : r[4]), status: st
    });
  }
  return out;
}
// The row number comes from the list the admin is looking at; the review number must still match, so a changed sheet can never hit the wrong row.
function reviewRowFor_(sh, d) {
  var row = Math.floor(Number(d.row));
  if (!sh || !(row >= 2) || row > sh.getLastRow()) { return 0; }
  return String(sh.getRange(row, 1).getValue()) === String(d.no) ? row : 0;
}
function reviewSetStatus_(d) {
  var status = String(d.status || "");
  if (REVIEW_STATUSES.indexOf(status) < 0) { return { success: false, error: "invalid" }; }
  var sh = reviewsSheet_(false), row = reviewRowFor_(sh, d);
  if (!row) { return { success: false, error: "review_not_found" }; }
  // Approve only what the admin actually saw: if the customer edited the review after the list was loaded, ask the admin to look again.
  if (status === "Approved" && (Number(sh.getRange(row, 9).getValue()) || 0) !== (Number(d.ver) || 0)) { return { success: false, error: "review_changed" }; }
  sh.getRange(row, 6).setValue(status);
  CacheService.getScriptCache().remove("rv_list");
  return { success: true, status: status };
}
function reviewDelete_(d) {
  var sh = reviewsSheet_(false), row = reviewRowFor_(sh, d);
  if (!row) { return { success: false, error: "review_not_found" }; }
  sh.deleteRow(row);
  CacheService.getScriptCache().remove("rv_list");
  return { success: true };
}

// Customer edits their own review: needs the review number + secret key given at submit time (kept in their browser).
// At most REVIEW_MAX_EDITS edits. An edited review goes back to "Pending" so it is checked again before it is shown.
function reviewEdit_(d) {
  if (String(d.website || "") !== "") { return { success: true }; }
  var rating = Math.round(Number(d.rating));
  var text = clean_(d.text, REVIEW_MAX_TEXT);
  var name = clean_(d.name, REVIEW_MAX_NAME);
  var street = clean_(d.street, REVIEW_MAX_STREET);
  if (!(rating >= 1 && rating <= 5)) { return { success: false, error: "rating_required" }; }
  if (text.length < 3) { return { success: false, error: "text_required" }; }
  if (/https?:\/\/|www\./i.test(text + " " + name + " " + street)) { return { success: false, error: "no_links" }; }
  var no = String(d.no || ""), tok = String(d.token || "");
  if (!/^R[0-9]{6,20}$/.test(no) || !/^[0-9a-f]{20}$/.test(tok)) { return { success: false, error: "edit_not_allowed" }; }
  var cache = CacheService.getScriptCache();
  if (cache.get("rv_e_" + no)) { return { success: false, error: "too_fast" }; }
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(10000)) { return { success: false, error: "busy" }; }
  var left;
  try {
    var sh = reviewsSheet_(false);
    if (!sh || sh.getLastRow() < 2) { return { success: false, error: "edit_not_allowed" }; }
    var ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues(), row = 0;
    for (var i = 0; i < ids.length; i++) { if (String(ids[i][0]) === no) { row = i + 2; break; } }
    if (!row) { return { success: false, error: "edit_not_allowed" }; }
    var meta = sh.getRange(row, 8, 1, 2).getValues()[0];
    if (String(meta[0]) !== tok) { return { success: false, error: "edit_not_allowed" }; }
    var used = Number(meta[1]) || 0;
    if (used >= REVIEW_MAX_EDITS) { return { success: false, error: "edit_limit" }; }
    sh.getRange(row, 3, 1, 4).setValues([[name, rating, text, "Pending"]]);
    sh.getRange(row, 7).setValue(street);
    sh.getRange(row, 9).setValue(used + 1);
    left = REVIEW_MAX_EDITS - used - 1;
    SpreadsheetApp.flush();
  } finally {
    try { lock.releaseLock(); } catch (e) { /* not held */ }
  }
  cache.put("rv_e_" + no, "1", 20);
  cache.remove("rv_list");
  return { success: true, editsLeft: left };
}

// POST {type:"review-submit"|"review-edit", ...}. Own route, so reviews work even when the store is closed and never use the order lock.
function reviewRoute_(e) {
  var d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return null; }
  if (!d || (d.type !== "review-submit" && d.type !== "review-edit")) { return null; }
  try { return json_(d.type === "review-edit" ? reviewEdit_(d) : reviewSubmit_(d)); } catch (err2) { return json_({ success: false, error: lockError_(err2) }); }
}

// ---------- Web app ----------
function doPost(e) {
  // Website analytics is handled first, with its own lock; the order code below is unchanged
  var analytics = analyticsRoute_(e);
  if (analytics) { return analytics; }
  // Customer reviews (public, spam-protected)
  var review = reviewRoute_(e);
  if (review) { return review; }
  // The store is closed for this delivery date: nothing is saved and the website shows the closing message
  // (the admin can still order to test the website: the admin key comes in the order's body as "testKey", is checked here, and the order is marked)
  var testOrder = false;
  if (storeIsClosed_()) {
    var td = null;
    try { td = JSON.parse(e.postData.contents); } catch (errT) { td = null; }
    if (td && td.testKey && analyticsAuth_({ key: td.testKey }) === null && ROLE_ === "admin") { testOrder = true; }
    else { var cl = storeClosure_(); return json_({ success: false, error: "store_closed", message: cl.message, date: cl.date }); }
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var d = JSON.parse(e.postData.contents);
    if (testOrder) { d.notes = "[TEST ORDER] " + String(d.notes || ""); }
    delete d.testKey;
    var countNow = saveOrder_(d);
    var missing = countNow && !testOrder ? addOrdered_(d.itemDetails, 1) : [];   // a test order does not use up the weekly stock
    // Optional email alert - remove the // to use:
    // MailApp.sendEmail("your-email@example.com", "Order #" + d.orderId + " - " + d.status, d.name + " " + d.mobile + "\n" + d.items + "\nTotal: " + d.total);
    return json_({ success: true, notFoundInProducts: missing });
  } catch (err) {
    return json_({ success: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Stock levels for the website (JSONP: ?callback=name)
function doGet(e) {
  // Translate ONE approved review: ?rvtr=<position in the approved list>&to=ta|en (JSONP). It takes a position, never free text,
  // so it cannot be used as a general translator. Uses Apps Script's built-in LanguageApp (no key, no cost); results are cached.
  if (e && e.parameter && e.parameter.rvtr !== undefined) {
    var tr;
    try { tr = reviewTranslate_(e.parameter.rvtr, e.parameter.to); } catch (errTr) { tr = { success: false, error: "translate_unavailable" }; }
    var cbT = e.parameter.callback;
    if (cbT && /^[A-Za-z0-9_$.]+$/.test(cbT)) { return ContentService.createTextOutput(cbT + "(" + JSON.stringify(tr) + ");").setMimeType(ContentService.MimeType.JAVASCRIPT); }
    return json_(tr);
  }
  // Approved customer reviews: ?reviews=1 (JSONP with &callback=name). Only "Approved" rows are ever returned.
  if (e && e.parameter && String(e.parameter.reviews || "") === "1") {
    var rv;
    try { rv = reviewsList_(); } catch (errRv) { rv = { success: false, error: "reviews_unavailable" }; }
    var cbR = e.parameter.callback;
    if (cbR && /^[A-Za-z0-9_$.]+$/.test(cbR)) { return ContentService.createTextOutput(cbR + "(" + JSON.stringify(rv) + ");").setMimeType(ContentService.MimeType.JAVASCRIPT); }
    return json_(rv);
  }
  // "Is this mobile number new?" (first orders must share the location). Only yes / no goes back, never any customer data.
  if (e && e.parameter && /^\d{10}$/.test(String(e.parameter.customer || ""))) {
    var res = { success: true, known: false };
    try { res.known = customerKnown_(e.parameter.customer); } catch (err) { res = { success: false }; }
    var cb0 = e.parameter.callback;
    if (cb0 && /^[A-Za-z0-9_$.]+$/.test(cb0)) { return ContentService.createTextOutput(cb0 + "(" + JSON.stringify(res) + ");").setMimeType(ContentService.MimeType.JAVASCRIPT); }
    return json_(res);
  }
  var out = { success: true, products: [], store: { closed: storeIsClosed_(), date: storeClosure_().date, message: storeClosure_().message, deliveryDate: deliveryNotice_().date, deliveryNote: deliveryNotice_().message } };
  try {
    var p = productsInfo_();
    if (p && p.sh.getLastRow() > 1) {
      var n = p.sh.getLastRow() - 1;
      var names = p.sh.getRange(2, p.name, n, 1).getValues();
      var limits = p.limit ? p.sh.getRange(2, p.limit, n, 1).getValues() : null;
      var ordered = p.sh.getRange(2, p.ordered, n, 1).getValues();
      for (var r = 0; r < n; r++) {
        if (!String(names[r][0]).trim()) { continue; }
        var lim = limits ? numberOrNull_(limits[r][0]) : null;
        var used = num_(ordered[r][0]);
        var ap = appProduct_(names[r][0]);
        out.products.push({ name: ap ? ap.name : String(names[r][0]).trim(), limit: lim, remaining: lim === null ? null : Math.max(0, lim - used) });
      }
    }
  } catch (err) { out = { success: false, error: String(err) }; }
  var cb = e && e.parameter && e.parameter.callback;
  if (cb && /^[A-Za-z0-9_$.]+$/.test(cb)) {
    return ContentService.createTextOutput(cb + "(" + JSON.stringify(out) + ");").setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return json_(out);
}

// ---------- Maintenance (run from the Apps Script editor when needed) ----------

// Start a new week: set every "Ordered This Week" to 0. Best run automatically every Sunday night:
// Apps Script > Triggers > Add trigger > resetOrderedThisWeek > Time-driven > Week timer > Sunday.
function resetOrderedThisWeek() {
  var p = productsInfo_();
  if (!p || p.sh.getLastRow() < 2) { return; }
  var n = p.sh.getLastRow() - 1;
  p.sh.getRange(2, p.ordered, n, 1).setValue(0);
  if (p.remaining && p.limit) {
    var limits = p.sh.getRange(2, p.limit, n, 1).getValues();
    for (var r = 0; r < n; r++) {
      var lim = numberOrNull_(limits[r][0]);
      if (lim !== null && !p.sh.getRange(r + 2, p.remaining).getFormula()) { p.sh.getRange(r + 2, p.remaining).setValue(lim); }
    }
  }
}

// Rebuild "Ordered This Week" from the Orders sheet for the most recent delivery date
// (use after deleting or cancelling orders by hand).
function recountFromOrders() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ORDERS_SHEET);
  if (!sh || sh.getLastRow() < 2) { return; }
  var cols = ordersColumns_(sh);
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
  var delivery = rows[rows.length - 1][cols.delivery - 1];
  resetOrderedThisWeek();
  rows.forEach(function (row) {
    if (row[cols.delivery - 1] !== delivery || isPending_(row[cols.status - 1])) { return; }
    try { addOrdered_(JSON.parse(row[cols.itemDetails - 1] || "[]"), 1); } catch (e) {}
  });
  // hand-entered orders for the same delivery day
  var dsh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(DELIVERY_SHEET);
  var iso = orderDeliveryDate_(delivery, cols.time ? rows[rows.length - 1][cols.time - 1] : "");
  if (iso && dsh && dsh.getLastRow() > 1) {
    dsh.getRange(2, 1, dsh.getLastRow() - 1, DELIVERY_HEADERS.length).getValues().forEach(function (r) {
      if (String(r[0]) === "" || String(r[DP.date - 1]) !== iso) { return; }
      try { addOrdered_(stockDetails_(JSON.parse(r[DP.details - 1] || "[]")), 1); } catch (e) {}
    });
  }
}
