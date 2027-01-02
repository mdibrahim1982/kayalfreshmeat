import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { adminCall, adminLogin, adminLogout } from "./analytics.js";
import { getAdminKey, setAdminKey, getAdminName, setAdminName } from "./adminSession.js";
import { LINES, fmtQty, DELIVERY_CHARGE, FREE_DELIVERY_FROM } from "./App.jsx"; // same products and prices as the website
import { ZONES, STREET_OPTIONS, OTHER_STREET, UNASSIGNED, HOME_PICKUP, zoneOfStreet } from "./zones.js";
import { PRODUCT_EN } from "./i18n.jsx";
import Combo from "./Combo.jsx";
import { waPayUrl, canRequestPay, orderRef, waThanksUrl, canThank } from "./payLink.js";
import { buildItems, sumItems, incQty, decQty, chargeSuggested, validateEntry, groupByZone, nextSundayISO, longDate, filterOptions, norm, websiteEntry, isUrl, lineForItem, qtyFromText, itemTotals, groupCurry, cutOrders, isNewOrder, matchStreet, composeAddress, mapLinkOf, PACKS, packOk, packShort, packFromText, PAY_STATUSES, PREPAID, payStatusOf, isPaidStatus, cashFlow } from "./deliveryLogic.js";
import Stickers from "./Stickers.jsx";
import SupplierBill from "./SupplierBill.jsx";
import ProfitLoss from "./ProfitLoss.jsx";
import { PortalLogin, PortalBanner, PortalButton, PortalLink } from "./Portal.jsx";
import MapView from "./MapView.jsx";
import gmapsPin from "./gmapsPin.js";
import "./delivery.css";

const lineHint = l => (l.kind === "kg" ? `₹${l.price}/kg${l.q250 ? ` · 250 gm ₹${l.q250}` : ""}${l.q350 ? ` · 350 gm ₹${Math.round(+(l.price * 0.35).toFixed(4))}` : ""}${l.min ? ` · min ${l.min} kg` : ""}` : `₹${l.price} each`);
// English name of a product line, so items can be found by typing in English or Tamil
const englishName = l => { const en = PRODUCT_EN[l.pid]; if (!en) return ""; const v = en.variants && en.variants[l.id]; return v ? `${en.name} – ${v}` : en.name; };
const ITEM_BASE = LINES.map(l => ({ key: l.id, line: l, label: l.name, en: englishName(l) }));

const rupee = n => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const WEEKS_AHEAD = 2;
// Delivery weeks to choose from: the next 2 Sundays (plus any dates already in use, e.g. a special delivery date)
const weekChoices = (...extra) => {
  const out = new Set(extra.filter(Boolean));
  let d = nextSundayISO();
  for (let i = 0; i < WEEKS_AHEAD; i++) { out.add(d); const [y, m, dd] = d.split("-").map(Number); const n = new Date(Date.UTC(y, m - 1, dd + 7)); d = n.toISOString().slice(0, 10); }
  return [...out].sort();
};
const EMPTY = { name: "", mobile: "", address: "", street: "", streetOther: "", pickup: "no", payment: "COD", addOn: "" }; // pickup "yes" = home pickup; payment "COD" = collect cash on delivery
const SIGN_OUT = { unauthorized: 1, not_configured: 1, too_many_attempts: 1, session_replaced: 1, session_expired: 1 };   // answers that mean "log in again"
const TOTALS_TAB = "__totals", CASH_TAB = "__cash", MAP_TAB = "__map", STATUS_TAB = "__status";
const UND_REASONS = { "UND-PHONE": "Phone Un Answered", "UND-DOOR": "Door Not Opened", "UND-LOCATION": "Location Not Clear" };
const tabLabel = t => (t === "Orders" ? "Orders" : t === STATUS_TAB ? "📋 Status" : t === HOME_PICKUP ? "🏠 Home Pickup" : t === TOTALS_TAB ? "📦 Item totals" : t === CASH_TAB ? "💰 Cash flow" : t === MAP_TAB ? "🗺 Map" : t);
const PAY_LABEL = { [PREPAID]: "✅ Paid online", "GPAY-PAID": "GPAY-PAID", "CASH-PAID": "CASH-PAID", "GPAY-PENDING": "GPAY-PENDING", "CASH-PENDING": "CASH-PENDING" };
// Which website orders have been viewed is remembered in this browser only (never sent anywhere)
const SEEN_KEY = "kfm-seen-orders", SINCE_KEY = "kfm-seen-since";

// Short two-note "pop" like a chat message (Web Audio, no file); does nothing if the browser blocks sound
let audioCtx = null;
function ping() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    audioCtx = audioCtx || new AC(); if (audioCtx.state === "suspended") audioCtx.resume();
    [[880, 0], [1175, 0.13]].forEach(([f, at]) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t0 = audioCtx.currentTime + at;
      o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
      o.connect(g); g.connect(audioCtx.destination); o.start(t0); o.stop(t0 + 0.3);
    });
  } catch (e) { /* silent */ }
  try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch (e) { /* silent */ }
}
const readSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || "{}") || {}; } catch (e) { return {}; } };
const readSince = () => { // first time the planner is opened in this browser: older orders are not "new"
  try { const v = Number(localStorage.getItem(SINCE_KEY)); if (v > 0) return v; const n = Date.now() + 19800000; localStorage.setItem(SINCE_KEY, String(n)); return n; } catch (e) { return Date.now() + 19800000; }
};
// "12 கிலோ 750 கிராம்" / "9 பீஸ்" for a supplier-list row (rows of old products are shown as ordered)
const qtyLabel = t => (t.line ? fmtQty(t.line, t.quantity) : t.kind === "kg" ? `${t.quantity} கிலோ` : `${t.quantity} பீஸ்`);
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch (err) { ok = false; } document.body.removeChild(ta); return ok;
  }
}
const ERRORS = {
  busy: "The sheet is busy because several people are updating at once. Please wait a few seconds and try again.",
  unauthorized: "Wrong password. Please try again.",
  session_replaced: "You were signed out because this login was used on another device. Please log in again.",
  session_expired: "Your session has ended. Please log in again.",
  login_in_use: "This login is already in use on another device. Ask that person to sign out, or try again in a few minutes.",
  shared_password: "This password is shared by more than one login. Ask the admin to give each person a different password.",
  forbidden: "This login can open the Delivery Planner orders only.",
  not_configured: "Admin key is not set. Add ANALYTICS_ADMIN_KEY in Apps Script > Project Settings > Script properties.",
  too_many_attempts: "Too many wrong attempts. Please wait 10 minutes and try again.",
  no_endpoint: "VITE_ORDER_ENDPOINT is not configured for this build.",
  not_found: "That order no longer exists.",
  unknown_action: "The Apps Script is out of date. Paste the latest google-apps-script.gs and create a new deployment version.",
};

// Tab row with ◀ ▶ arrows (shown only when the tabs do not all fit); swiping still works too
function TabScroller({ children, dep, active }) {
  const ref = useRef(null);
  const [can, setCan] = useState({ l: false, r: false });
  const update = useCallback(() => {
    const el = ref.current;
    if (el) setCan({ l: el.scrollLeft > 4, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);
  useEffect(() => {
    update();
    const el = ref.current;
    const on = el.querySelector('[aria-selected="true"]');
    if (on) el.scrollLeft = Math.max(0, on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2); // keep the chosen tab in view (sideways only)
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [dep, active, update]);
  const go = dir => ref.current && ref.current.scrollBy({ left: dir * Math.max(120, ref.current.clientWidth * 0.7), behavior: "smooth" });
  return (
    <div className="dp-tabwrap">
      {false && <button type="button" className="dp-arrow" onClick={() => go(-1)} disabled={!can.l} aria-label="Scroll tabs left">◀</button>}
      <div className="dp-tabs" role="tablist" aria-label="Order groups" ref={ref} onScroll={update}>{children}</div>
      {false && <button type="button" className="dp-arrow" onClick={() => go(1)} disabled={!can.r} aria-label="Scroll tabs right">▶</button>}
    </div>
  );
}

// Street choices for assigning a website order by hand (no "not in the list" option here)
const streetChoices = q => {
  const all = STREET_OPTIONS.map(o => ({ key: o.street, label: o.street, badge: o.zone, group: q.trim() ? undefined : o.zone, street: o.street, zone: o.zone }));
  return q.trim() ? filterOptions(all, q, o => [o.street, o.zone]) : all;
};
// Text with web links turned into clickable links (the landmark column often holds a Google Maps link)
const withLinks = text => String(text || "").split(/(https?:\/\/\S+)/i).map((p, i) => (isUrl(p) ? <a key={i} href={p} target="_blank" rel="noreferrer">📍 map link</a> : p));
// Toolbar icons drawn as SVG so they stay large and sharp on every phone (text symbols like ↻ come out tiny in many fonts)
const ICONS = {
  refresh: <><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>,
  word: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M12 11v6m-3-3 3 3 3-3" /></>,
  tag: <><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" /><circle cx="8" cy="8" r="1.4" /></>,
  out: <><path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5" /><path d="M16 8l4 4-4 4M20 12H9" /></>,
};
const Icon = ({ n }) => <svg className="dp-svg" viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[n]}</svg>;
const mapOf = en => en.mapUrl || mapLinkOf(en.address, en.landmark, en.notes, en.area);
const itemText = it => it.text || `${it.name}${it.qtyText ? ` – ${it.qtyText}` : ""}`;
const mergeDates = (...lists) => {
  const m = {}; lists.forEach(l => (l || []).forEach(d => { m[d.date] = (m[d.date] || 0) + d.count; }));
  return Object.keys(m).sort().reverse().map(date => ({ date, count: m[date] }));
};

export default function DeliveryPlanner() {
  const [key, setKeyState] = useState(getAdminKey());
  const [role, setRole] = useState("admin");        // "rep" = salesman key: the Orders tab only (the server refuses everything else)
  const rep = role === "rep";
  const [loggingIn, setLoggingIn] = useState(false);
  const [userName, setUserName0] = useState(getAdminName());
  const setUserName = n => { setUserName0(n); setAdminName(n); };   // the name shown in the welcome line
  const [relOpen, setRelOpen] = useState(false), [salesmen, setSalesmen] = useState(null);
  const [showTop, setShowTop] = useState(false);   // "back to top" button once the page is scrolled down
  useEffect(() => {
    const on = () => setShowTop(window.scrollY > 500);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const toTop = () => window.scrollTo({ top: 0, behavior: window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const [myZones, setMyZones] = useState(null);   // zones the admin gave this salesman (null = all); the server also keeps his hand-entered orders to these
  const [zDraft, setZDraft] = useState({});       // admin: zones ticked per salesman in the panel, before Save
  const ALL_ZONES = useMemo(() => [HOME_PICKUP, ...ZONES.map(z => z.id), UNASSIGNED], []);
  const zoneLabel = z => (z === HOME_PICKUP ? "🏠 Home Pickup" : z);
  const saveZones = async m => {
    const list = zDraft[m.id] || ALL_ZONES;
    try {
      const r = await adminCall("delivery-salesman-zones", key, { id: m.id, zones: list });
      if (r && r.success) { setNotice(r.zones ? `${m.name} now has: ${r.zones.map(zoneLabel).join(", ")}.` : `${m.name} now has every zone.`); setZDraft(d => { const n = { ...d }; delete n[m.id]; return n; }); loadSalesmen(); }
      else if (r && r.error === "no_zone") setError("Tick at least one zone for " + m.name + ".");
      else fail(r);
    } catch (e) { setError("Could not reach the server. Check your connection and try again."); }
  };
  // admin only: who is logged in, and a button to let a salesman log in again at once (his phone was lost, switched off ...)
  const loadSalesmen = async () => {
    try { const r = await adminCall("delivery-session-list", key); if (r && r.success) setSalesmen(r.salesmen); else fail(r); }
    catch (e) { setError("Could not reach the server. Check your connection and try again."); }
  };
  const toggleSalesmen = () => { const v = !relOpen; setRelOpen(v); if (v) { setSalesmen(null); loadSalesmen(); } };
  const releaseRep = async m => {
    try {
      const r = await adminCall("delivery-session-reset", key, { id: m.id });
      if (r && r.success) { setNotice(`${m.name}'s login is released. He can log in again now.`); loadSalesmen(); } else fail(r);
    } catch (e) { setError("Could not reach the server. Check your connection and try again."); }
  };
  const setKey = k => { setAdminKey(k); setKeyState(k); if (!k) { setRole("admin"); setUserName(""); setRelOpen(false); setMyZones(null); setZDraft({}); } };
  const [input, setInput] = useState("");
  const [date, setDate0] = useState(nextSundayISO());
  const datePicked = useRef(false);   // true once the person chooses a date himself; until then the planner follows the delivery date (special date when set)
  const setDate = d => { datePicked.current = true; setDate0(d); };
  const [entries, setEntries] = useState([]);
  const [dates, setDates] = useState([]);
  // Quick-pick chips: the 2 most recent past delivery dates, plus today / upcoming ones and the date being viewed (older dates stay reachable with the date picker)
  const chipDates = useMemo(() => {
    const n = new Date(), today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
    let past = 0;
    return dates.filter(d => (d.date >= today || d.date === date) ? true : ++past <= 2);
  }, [dates, date]);
  const [webOrders, setWebOrders] = useState([]);   // confirmed website orders (Orders sheet) for the chosen date
  const [overrides, setOverrides] = useState({});    // streets assigned by hand: { orderNo: { street, zone } }
  const [edits, setEdits] = useState({});            // website orders edited in the planner: { orderNo: edited entry }
  const [deletedWeb, setDeletedWeb] = useState([]);  // website orders the admin deleted for this date (kept in the sheet, can be restored)
  const [showDel, setShowDel] = useState(false);
  const [moveFor, setMoveFor] = useState("");        // id of the order whose delivery week is being changed
  const [moveSel, setMoveSel] = useState("");
  const [warn, setWarn] = useState("");
  const [assignFor, setAssignFor] = useState("");    // id of the website order whose street is being chosen
  const [aq, setAq] = useState("");
  const [showForm, setShowForm] = useState(false); // the hand-entered order form is folded away until needed
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [f, setF] = useState(EMPTY);
  const [qty, setQty] = useState({});
  const [pack, setPack] = useState({});   // packing per kg item: 0.5 = half-kg packets, 0.25 = quarter-kg packets (missing = one pack)
  const [charge, setCharge] = useState("no");
  const [touched, setTouched] = useState(false);
  const [editId, setEditId] = useState("");
  const [editWebId, setEditWebId] = useState(""); // order no of the website order being edited ("" = a hand-entered order)
  const [editDate, setEditDate] = useState("");
  const [legacy, setLegacy] = useState([]);        // items of an edited order that are not in the product list any more
  const [orig, setOrig] = useState({});            // original quantity + amount per line: the price is kept while the quantity is unchanged
  const [errs, setErrs] = useState({});
  const [saving, setSaving] = useState(false);
  // "Close the store": customers see the closing message and cannot order for deliveries up to the chosen date
  const [store, setStore] = useState(null);              // { closed, date, message, active, nextDelivery } from the server
  const [stDate, setStDate] = useState("");
  const [stMsg, setStMsg] = useState("");
  const [stBusy, setStBusy] = useState(false);
  const [ntDate, setNtDate] = useState(""), [ntMsg, setNtMsg] = useState("");   // special delivery date shown to customers before they order
  const [stOpen, setStOpen] = useState(false);          // the store settings are folded away until needed
  const [codes, setCodes] = useState({});   // street codes edited on the map
  const [pinPos, setPinPos] = useState({});            // street pins the delivery person placed on the map ({ street: {x, y} })
  const [payMap, setPayMap] = useState({});            // payment status per order, set by the delivery person ({ orderId: "GPAY-PAID" … })
  const [seen, setSeen] = useState(readSeen);
  const sound = true; // the new-order sound is always on
  const [toast, setToast] = useState(null);             // WhatsApp-style pop-up for a newly arrived order
  const knownNew = useRef(null);          // website orders already viewed
  const [since] = useState(readSince);
  const [showStickers, setShowStickers] = useState(false);   // 5 x 5 cm packing-box stickers
  const [working, setWorking] = useState("");   // status message while an order / street is being saved (shown as a banner, buttons are locked)
  const [exporting, setExporting] = useState(false);
  const [customers, setCustomers] = useState(null);   // every customer from the Orders + Delivery Plan sheets (loaded when the form is first opened)
  const [cq, setCq] = useState(""), [cOpen, setCOpen] = useState(false);
  const [sq, setSq] = useState(""); // text typed in the street autocomplete
  const [iq, setIq] = useState(""); // text typed in the item autocomplete

  const items = useMemo(() => buildItems(LINES, qty, fmtQty, pack).map(i => (orig[i.id] && orig[i.id].quantity === i.quantity ? { ...i, amount: orig[i.id].amount } : i)).concat(legacy), [qty, orig, legacy, pack]);
  const subtotal = sumItems(items);
  // Suggested from the website rule until the admin picks Yes / No manually (no extra render, so no flicker)
  const chargeOn = f.pickup === "yes" ? "no" : touched ? charge : (chargeSuggested(subtotal, FREE_DELIVERY_FROM) ? "yes" : "no"); // home pickup: no charge
  const deliveryCharge = chargeOn === "yes" ? DELIVERY_CHARGE : 0;
  const total = subtotal + deliveryCharge;
  const webEntries = useMemo(() => webOrders.map(o => websiteEntry(o, overrides[o.orderId], edits[o.orderId])), [webOrders, overrides, edits]);
  const allEntries = useMemo(() => [...entries, ...webEntries].filter(en => !(rep && myZones) || myZones.includes(en.homePickup ? HOME_PICKUP : en.zone || UNASSIGNED)), [entries, webEntries, rep, myZones]);   // a salesman sees only the zones the admin gave him
  const groups = useMemo(() => groupByZone(allEntries), [allEntries]);
  // Main tabs: Paid / To collect / Un Delivered (each split by Home pickup, Zone 1, Zone 2 …) + Map, Item totals, Cash flow
  const [tab, setTab] = useState("Orders");
  const byZone = useMemo(() => Object.fromEntries(groups.map(g => [g.zone, g])), [groups]);
  const tabs = rep ? ["Orders"] : ["Orders", STATUS_TAB, MAP_TAB, TOTALS_TAB, CASH_TAB];   // Orders lists what is left to deliver, split as Home pickup, Zone 1, Zone 2 …; Status shows every order's updated status
  const activeTab = tabs.includes(tab) ? tab : "Orders";
  // Payment filter (applies to every zone tab): Paid = paid online or marked GPAY-PAID / CASH-PAID; To collect = still pending
  const payF = "all";
  const stat = en => payStatusOf(en, payMap);
  const flow = useMemo(() => cashFlow(allEntries, payMap), [allEntries, payMap]);
  const hideDel = activeTab === "Orders";          // the Orders tab leaves out delivered orders so only pending ones are left (delivered ones are in the Status tab)
  const isDelivered = en => payMap["DLV:" + en.id] === "DELIVERED";
  const delCount = useMemo(() => allEntries.filter(en => payMap["DLV:" + en.id] === "DELIVERED").length, [allEntries, payMap]);
  const inTab = (t, en) => t === "Orders" ? payMap["DLV:" + en.id] !== "DELIVERED" : true;
  const tabCount = t => allEntries.filter(en => inTab(t, en)).length;
  const [oq, setOq] = useState(""), [oOpen, setOOpen] = useState(false);
  const oqOn = oq.trim().length >= 2;
  const fGroups = useMemo(() => groups.map(g => {   // searching looks through every tab, so an order is always found
    // pending orders first, delivered ones sink to the bottom (the original order is kept inside each part)
    const list = g.entries.filter(en => (oqOn || payF === "all" || (payF === "paid") === isPaidStatus(payStatusOf(en, payMap))) && !(!oqOn && hideDel && payMap["DLV:" + en.id] === "DELIVERED"))
      .map((en, i) => ({ en, i, d: payMap["DLV:" + en.id] === "DELIVERED" ? 2 : payMap["UND:" + en.id] ? 1 : 0 })).sort((a, b) => a.d - b.d || a.i - b.i).map(x => x.en);
    return { ...g, entries: list, count: list.length, total: list.reduce((t, en) => t + (+en.total || 0), 0) };
  }), [groups, payMap, payF, hideDel, oqOn]);
  // second row of tabs inside Paid / To collect / Un Delivered: Home Pickup, Zone 1, Zone 2 ...
  const [zt, setZt] = useState("");
  const subTabs = [HOME_PICKUP, ...ZONES.map(z => z.id), ...(groups.some(g => g.zone === UNASSIGNED) ? [UNASSIGNED] : [])].filter(z => !(rep && myZones) || myZones.includes(z));
  const activeZone = subTabs.includes(zt) ? zt : (subTabs.find(z => groups.some(g => g.zone === z)) || HOME_PICKUP);   // first zone that has orders until one is chosen
  const fBy = useMemo(() => Object.fromEntries(fGroups.map(g => [g.zone, g])), [fGroups]);
  // Find an order to edit: typing a name / mobile / order no. / street lists the matches from every zone and shows suggestions
  const matchOrder = (en, q) => {
    const t = q.trim(), d = t.replace(/\D/g, "");
    if (d.length >= 3 && d.length >= t.replace(/\s/g, "").length - 1) return String(en.mobile || "").includes(d) || String(en.alt || "").includes(d) || String(en.orderId || en.id || "").includes(d);
    const nq = norm(t);
    return [en.name, en.street, en.address, en.orderId, en.id].some(v => norm(v).includes(nq));
  };
  const orderHits = useMemo(() => (oqOn ? allEntries.filter(en => matchOrder(en, oq)) : []), [allEntries, oq]); // eslint-disable-line react-hooks/exhaustive-deps
  const [stD, setStD] = useState("all"), [stP, setStP] = useState("any");   // Status tab filters: delivery state, payment state
  const delState = en => (payMap["DLV:" + en.id] === "DELIVERED" ? "delivered" : payMap["UND:" + en.id] ? "undelivered" : "pending");
  const statusRows = useMemo(() => groups.flatMap(g => g.entries.map(en => ({ en, zone: g.zone, ds: delState(en), paid: isPaidStatus(payStatusOf(en, payMap)) }))), [groups, payMap]); // eslint-disable-line react-hooks/exhaustive-deps
  const special = activeTab === TOTALS_TAB || activeTab === CASH_TAB || activeTab === MAP_TAB || activeTab === STATUS_TAB;
  const shown = (special ? [] : oqOn ? fGroups : fBy[activeZone] ? [fBy[activeZone]] : [])
    .map(g => (oqOn && !special ? (() => { const l = g.entries.filter(en => matchOrder(en, oq)); return { ...g, entries: l, count: l.length, total: l.reduce((t, en) => t + (+en.total || 0), 0) }; })() : g))
    .filter(g => g.entries.length);
  const isNew = en => isNewOrder(en, seen, since);
  const newCount = useMemo(() => allEntries.filter(en => isNewOrder(en, seen, since)).length, [allEntries, seen, since]);
  const newIn = t => allEntries.filter(en => isNewOrder(en, seen, since) && inTab(t, en)).length;
  // A new order arrives: pop-up + sound + vibration, and the page title shows the count (like an unread chat)
  useEffect(() => {
    const cur = allEntries.filter(isNew);
    const ids = new Set(cur.map(en => en.orderId));
    if (knownNew.current) {
      const fresh = cur.filter(en => !knownNew.current.has(en.orderId));
      if (fresh.length) {
        if (sound) ping();
        const en = fresh[fresh.length - 1];
        setToast({ id: en.orderId, text: fresh.length > 1 ? `${fresh.length} new orders` : `${en.name} · ${rupee(en.total)}` });
      }
    }
    knownNew.current = ids;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allEntries, seen]);
  useEffect(() => { if (!toast) return undefined; const id = setTimeout(() => setToast(null), 9000); return () => clearTimeout(id); }, [toast]);
  useEffect(() => {
    const base = "Delivery Planner";
    document.title = newCount > 0 ? `(${newCount}) New order${newCount === 1 ? "" : "s"} – ${base}` : base;
    return () => { document.title = base; };
  }, [newCount]);
  const showNew = () => {
    const en = allEntries.find(isNew); setToast(null); if (!en) return;
    if (!inTab(activeTab, en)) setTab("Orders");
    const g = groups.find(x => x.entries.includes(en)); if (g) setZt(g.zone);
    setTimeout(() => { const el = document.getElementById("order-" + en.orderId); if (el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }, 120);
  };
  const markSeen = ids => setSeen(prev => {
    if (!ids.some(id => !prev[id])) return prev;
    const n = { ...prev }; ids.forEach(id => { n[id] = 1; });
    const keep = Object.keys(n).slice(-1500); const out = {}; keep.forEach(k => { out[k] = 1; }); // keep the list short
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(out)); } catch (e) { /* private mode: only for this visit */ }
    return out;
  });
  // everything ordered for this delivery day (all groups), added up per item
  const cashText = useMemo(() => [`Cash flow – ${longDate(date)}`, `Collected: ${rupee(flow.collected.amount)} (${flow.collected.count})`, ...flow.rows.map(r => `  ${PAY_LABEL[r.key].replace("✅ ", "")}: ${r.count} · ${rupee(r.amount)}`), `To collect: ${rupee(flow.toCollect.amount)} (${flow.toCollect.count})`, `All orders: ${rupee(flow.all.amount)} (${flow.all.count})`].join("\n"), [flow, date]);
  // Saves one flag in the "Delivery Payments" sheet: a payment status (key = order id) or "delivered" (key = "DLV:" + order id).
  // It shows at once and is rolled back if saving fails.
  // Map pins: dropped / moved pins are shown at once and saved in the "Delivery Map Pins" sheet
  async function placePin(street, x, y) {
    const before = pinPos[street];
    setPinPos(m => ({ ...m, [street]: { x, y } }));
    try { const r = await adminCall("delivery-pin-set", key, { street, x, y }); if (!r.success) throw new Error(r.error || "fail"); }
    catch (e) { setPinPos(m => { const n = { ...m }; if (before) n[street] = before; else delete n[street]; return n; }); setError("Could not save the pin. Check your connection and try again."); }
  }
  async function saveCode(street, code) {
    const c = String(code || "").trim().toUpperCase().slice(0, 6), before = codes[street];
    if ((before || "") === c) return;
    setCodes(m => { const n = { ...m }; if (c) n[street] = c; else delete n[street]; return n; });
    try { const r = await adminCall("delivery-code-set", key, { street, code: c }); if (!r.success) throw new Error("fail"); }
    catch (e) { setCodes(m => { const n = { ...m }; if (before) n[street] = before; else delete n[street]; return n; }); setError("Could not save the code. Check your connection and try again."); }
  }
  async function resetPin(street) {
    const before = pinPos[street];
    setPinPos(m => { const n = { ...m }; delete n[street]; return n; });
    try { const r = await adminCall("delivery-pin-delete", key, { street }); if (!r.success) throw new Error("fail"); }
    catch (e) { if (before) setPinPos(m => ({ ...m, [street]: before })); setError("Could not reset the pin."); }
  }
  const [fly, setFly] = useState("");                   // key of the card / button that is playing its whirl animation
  const justSaved = useRef({});   // statuses changed on this phone: { key: { v: value, t: time, live: still saving } }
  async function saveFlag(k, status) {
    const before = payMap[k] || "";
    if (before === status) return;
    justSaved.current[k] = { v: status, t: Date.now(), live: true };
    const put = v => setPayMap(m => { const n = { ...m }; if (v) n[k] = v; else delete n[k]; return n; });
    setError(""); put(status);
    try {
      const r = await adminCall("delivery-pay-set", key, { id: k, status });
      if (!r.success) { delete justSaved.current[k]; put(before); fail(r); return; }
      justSaved.current[k] = { v: status, t: Date.now(), live: false };
    } catch (e) {
      delete justSaved.current[k];
      put(before);
      setError("Could not save. Check your connection and try again.");
    }
  }
  // A payment button spins once; tapping the status that is already set takes it back (so an accidental tap is one tap to fix)
  const setPay = (en, status) => {
    const same = payMap[en.id] === status;
    setFly(en.id + status); setTimeout(() => setFly(f => (f === en.id + status ? "" : f)), 650);
    saveFlag(en.id, same ? "" : status);
  };
  // Delivered: the card whirls away like flying off, then drops to the bottom. ↩ Undo on the small card brings it back.
  const [undOpen, setUndOpen] = useState("");
  useEffect(() => {
    if (!undOpen) return undefined;
    const close = e => { if (!(e.target.closest && e.target.closest(".dp-undwrap"))) setUndOpen(""); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [undOpen]);
  // Not delivered: the card whirls away to the bottom of the list (like "Mark delivered"), then the reason is saved
  const setUndelivered = (en, reason) => {
    setUndOpen("");
    if (!reason) { saveFlag("UND:" + en.id, ""); return; }
    setFly(en.id); setTimeout(() => { setFly(f => (f === en.id ? "" : f)); saveFlag("UND:" + en.id, reason); }, 700);
  };
  // Payment still pending: WhatsApp opens with a thank-you + the GPay number to pay to, for the customer (the rep only taps Send).
  // It is opened right here in the tap (before the card animation) so the browser does not block it.
  const [payAsk, setPayAsk] = useState(null);   // set when the browser blocked the WhatsApp window: shows a tap-to-open bar
  const openWa = (en, url) => { const w = window.open(url, "_blank"); if (!w) setPayAsk({ name: en.name, url }); return true; };
  // Pending payment -> thank-you + GPay payment request.  Already paid -> thank-you with the review and re-order links.
  const askPay = en => {
    if (isPaidStatus(stat(en))) return canThank(en) ? openWa(en, waThanksUrl(en)) : false;
    return canRequestPay(en) ? openWa(en, waPayUrl(en)) : false;
  };
  // Payment status changed in a drop-down: a delivered order that has just become paid (GPAY-PAID / CASH-PAID) gets the thank-you note
  const onPayChange = (en, value) => {
    const wasPaid = isPaidStatus(stat(en));
    saveFlag(en.id, value);
    if (isDelivered(en) && !wasPaid && (value === "GPAY-PAID" || value === "CASH-PAID") && canThank(en)) openWa(en, waThanksUrl(en));
  };
  // Payment status must be chosen on purpose before an order can be marked delivered (a wrong default would send the customer a wrong WhatsApp message)
  const needSet = en => stat(en) !== PREPAID && !payMap[en.id];
  const [needHint, setNeedHint] = useState("");
  const tryDeliver = en => { if (needSet(en)) { setNeedHint(en.id); return; } setNeedHint(""); setDelivered(en, true); };
  const payOptions = () => [<option key="_" value="">⚠ Set Pay Status</option>, ...PAY_STATUSES.map(st => <option key={st} value={st}>{st}</option>)];   // "Set Pay Status" is always the first choice; picking it clears the saved status
  const setDelivered = (en, on) => {
    if (!on) { saveFlag("DLV:" + en.id, ""); if (payMap[en.id]) saveFlag(en.id, ""); return; }   // undo: the payment choice goes back to "Set Pay Status" so it must be chosen again on purpose
    askPay(en);
    setFly(en.id); setTimeout(() => { setFly(f => (f === en.id ? "" : f)); saveFlag("DLV:" + en.id, "DELIVERED"); if (payMap["UND:" + en.id]) saveFlag("UND:" + en.id, ""); }, 700);
  };
  const totals = useMemo(() => groupCurry(itemTotals(allEntries, LINES), allEntries, LINES), [allEntries]);
  const rawTotals = useMemo(() => itemTotals(allEntries, LINES), [allEntries]);   // un-grouped, for the supplier bill
  // Leg meat / neck meat that customers asked for in their order notes: a block below the மொத்த கறி rows
  const cuts = useMemo(() => cutOrders(allEntries, LINES), [allEntries]);
  const totalsView = useMemo(() => {
    const extra = [["leg", "கால் கறி (leg meat)"], ["neck", "கழுத்து கறி (neck meat)"]].filter(([k]) => cuts[k].length)
      .map(([k, name]) => ({ key: k + "-cut", name, kind: "kg", quantity: +cuts[k].reduce((s, w) => s + w.kg, 0).toFixed(3), line: null, child: true, split: true, orders: cuts[k].length, who: cuts[k] }));
    if (!extra.length) return totals;
    // normally under மொத்த கறி; when no beef / boneless / minced was ordered, as a block of its own at the end
    return totals.some(t => t.group) ? totals.map(t => (t.group ? { ...t, splitRows: extra } : t)) : [...totals, { key: "cuts-only", name: "", cutsOnly: true, splitRows: extra }];
  }, [totals, cuts]);
  const totalsText = useMemo(() => `Kayal Fresh Meat – items needed for ${longDate(date)}\n\n` + totalsView.map((t, i) => t.cutsOnly ? `Asked in the add-on / order notes:` + t.splitRows.map(x => `\n   • ${x.name} – ${x.quantity > 0 ? qtyLabel(x) : "no meat weight in the order"} (${x.who.map(w => `${w.name}: ${w.kg > 0 ? qtyLabel({ kind: "kg", quantity: w.kg }) : "no meat weight in the order"}`).join("; ")})`).join("") : `${i + 1}. ${t.name} – ${qtyLabel(t)}` + (t.parts ? t.parts.map(x => `\n   • ${x.name} – ${qtyLabel(x)}`).join("") : "") + (t.splitRows ? `\n   Asked in the add-on / order notes:` + t.splitRows.map(x => `\n   • ${x.name} – ${x.quantity > 0 ? qtyLabel(x) : "no meat weight in the order"} (${x.who.map(w => `${w.name}: ${w.kg > 0 ? qtyLabel({ kind: "kg", quantity: w.kg }) : "no meat weight in the order"}`).join("; ")})`).join("") : "")).join("\n"), [totalsView, date]);
  const clearErr = k => { if (errs[k]) setErrs({ ...errs, [k]: undefined }); }; // a message disappears as soon as the field is corrected
  const up = k => e => { setF({ ...f, [k]: e.target.value }); clearErr(k); };

  // ---- Street autocomplete: type a street or a zone ("zone 2"); the zone is shown beside every street
  const streetOptions = useMemo(() => {
    const q = sq.trim();
    const all = STREET_OPTIONS.map(o => ({ key: o.street, label: o.street, badge: o.zone, group: q ? undefined : o.zone, street: o.street, zone: o.zone }));
    const list = q ? filterOptions(all, q, o => [o.street, o.zone]) : all;
    if (q && !STREET_OPTIONS.some(o => norm(o.street) === norm(q))) list.push({ key: "__other", label: `Use “${q}” (not in the list)`, badge: UNASSIGNED, other: true });
    return list;
  }, [sq]);
  const typeStreet = v => {
    setSq(v); clearErr("street");
    const hit = STREET_OPTIONS.find(o => norm(o.street) === norm(v));
    if (hit) setF({ ...f, street: hit.street, streetOther: "" });          // typed it in full -> selected
    else if (f.street) setF({ ...f, street: "", streetOther: "" });        // text changed -> selection cleared
  };
  const pickStreet = o => {
    clearErr("street");
    if (o.other) setF({ ...f, street: OTHER_STREET, streetOther: sq.trim() });
    else { setF({ ...f, street: o.street, streetOther: "" }); setSq(o.street); }
  };

  // ---- Item autocomplete: type Tamil or English; picking adds the item (picking it again adds one more step)
  const setLinePack = (l, v) => setPack(p => { const n = { ...p }; if (v && n[l.id] !== v) n[l.id] = v; else delete n[l.id]; return n; });
  const setLineQty = (l, v) => setQty(prev => { const n = { ...prev }; if (v > 0) n[l.id] = v; else delete n[l.id]; return n; });
  const itemOptions = useMemo(() => {
    const base = ITEM_BASE.map(o => ({ key: o.key, line: o.line, label: o.label, en: o.en, sub: [o.en, lineHint(o.line)].filter(Boolean).join(" · "), badge: qty[o.key] > 0 ? `✓ ${fmtQty(o.line, qty[o.key])}` : undefined }));
    return iq.trim() ? filterOptions(base, iq, o => [o.label, o.en]) : base;
  }, [iq, qty]);
  const pickItem = o => { setLineQty(o.line, incQty(o.line, qty[o.line.id] || 0)); setIq(""); clearErr("items"); };
  const addedLines = Object.keys(qty).filter(id => qty[id] > 0).map(id => LINES.find(l => l.id === id)).filter(Boolean);

  const fail = r => {
    const code = r && r.error;
    if (SIGN_OUT[code]) { setKey(""); setEntries([]); setWebOrders([]); setEdits({}); setDeletedWeb([]); }
    if (code === "limit") { // a hand-entered order may not go past the weekly limit
      const msg = "🚫 " + ((r && r.message) || "Weekly limit reached for an item.") + " Reduce the quantity to save this order.";
      setErrs(e => ({ ...e, items: msg })); setError(msg);
      setTimeout(() => { const el = document.getElementById("dp-items") || document.querySelector(".dp-err"); if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" }); }, 60);
      return;
    }
    setError(ERRORS[code] || (r && r.error) || "Something went wrong. Please try again.");
  };

  // Loads hand-entered orders ("Delivery Plan" sheet) and website orders ("Orders" sheet) for the date
  const load = useCallback(async (k, d, quiet) => {
    if (!quiet) { setLoading(true); setError(""); setWarn(""); }
    try {
      // one request carries everything (an older server without the bundle falls back to four separate requests)
      let a, b, pm, pp;
      const bun = await adminCall("delivery-bundle", k, { date: d });
      if (bun && bun.success) { a = bun.list; b = bun.orders; pm = bun.pay; pp = bun.pins; if (bun.codes) setCodes(bun.codes); setRole(bun.role === "rep" ? "rep" : "admin"); if (bun.name) setUserName(bun.name); setMyZones(bun.role === "rep" && bun.zones ? bun.zones : null); }
      else if (bun && bun.error === "unknown_action") [a, b, pm, pp] = await Promise.all([adminCall("delivery-list", k, { date: d }), adminCall("delivery-orders", k, { date: d }), adminCall("delivery-pay-list", k, {}).catch(() => null), adminCall("delivery-pins-list", k, {}).catch(() => null)]);
      else { a = bun; b = bun; }
      const authFail = r => r && SIGN_OUT[r.error];
      if (authFail(a)) { fail(a); setLoading(false); return; }
      if (authFail(b)) { fail(b); setLoading(false); return; }
      if (quiet && !(a && a.success) && !(b && b.success)) return; // a failed background refresh keeps what is on screen
      const problems = [];
      if (a && a.success) setEntries(a.entries); else { setEntries([]); problems.push("Hand-entered orders: " + (ERRORS[a && a.error] || (a && a.error) || "could not be loaded")); }
      if (b && b.success) { setWebOrders(b.orders); setOverrides(b.overrides || {}); setEdits(b.edits || {}); setDeletedWeb(Array.isArray(b.deleted) ? b.deleted : []); } else { setWebOrders([]); setOverrides({}); setEdits({}); setDeletedWeb([]); problems.push("Website orders: " + (ERRORS[b && b.error] || (b && b.error) || "could not be loaded")); }
      if (pp && pp.success && pp.pins) setPinPos(pp.pins);
      if (pm && pm.success && pm.statuses) {
        // A status saved a moment ago may not be in this answer yet (another request was still being written). Keep what this phone
        // just changed for a minute, so "Mark delivered" / payment / reason never flips back by itself.
        const merged = { ...pm.statuses }, now = Date.now();
        Object.keys(justSaved.current).forEach(k => {
          const o = justSaved.current[k];
          if (now - o.t > 60000 && !o.live) { delete justSaved.current[k]; return; }
          if (o.v) merged[k] = o.v; else delete merged[k];
        });
        setPayMap(merged); // (an older server without payment statuses just keeps the defaults)
      }
      setDates(mergeDates(a && a.success ? a.dates : [], b && b.success ? b.dates : []));
      if (problems.length && !quiet) setWarn(problems.join(" "));
    } catch (e) { if (!quiet) setError("Could not reach the server. Check your connection and try again."); }
    setLoading(false);
  }, []);

  useEffect(() => { if (key) load(key, date); }, [key, date, load]);
  // New website orders show up by themselves: quiet refresh every 20 seconds while the page is open and visible and nothing is being saved
  const busy = useRef(false);
  busy.current = !!(working || saving || exporting || Object.keys(justSaved.current).some(k => justSaved.current[k].live));
  useEffect(() => {
    if (!key) return undefined;
    const id = setInterval(() => { if (!document.hidden && !busy.current) load(key, date, true); }, 30000);
    const back = () => { if (!document.hidden && !busy.current) load(key, date, true); };   // refresh as soon as the phone comes back to this page
    document.addEventListener("visibilitychange", back);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", back); };
  }, [key, date, load]);
  useEffect(() => { const t = document.title; document.title = "Delivery Planner"; return () => { document.title = t; }; }, []);

  useEffect(() => {
    if (!key) { setStore(null); return; }
    let live = true;
    adminCall("delivery-store-get", key).then(r => {
      if (!live || !r || !r.success) return;
      setStore(r); setStDate(r.closed && r.date ? r.date : r.nextDelivery); setStMsg(r.message || ""); setNtDate(r.noticeDate || ""); setNtMsg(r.noticeMessage || "");
      if (rep && r.currentDelivery) setDate0(r.currentDelivery);   // a salesman always works on this week (until the window reopens)
      else if (!datePicked.current && r.nextDelivery) setDate0(r.nextDelivery);   // the planner opens on the date orders are really delivered on
    }).catch(() => {});
    return () => { live = false; };
  }, [key]);
  async function saveNotice(clear) {
    if (stBusy) return;
    if (!clear && !ntDate) { setError("Choose the delivery date customers should be told about."); return; }
    setStBusy(true); setError(""); setNotice("");
    try {
      const r = await adminCall("delivery-notice-set", key, { date: clear ? "" : ntDate, message: ntMsg.trim() });
      if (!r.success) fail(r);
      else { setStore(r); setNtDate(r.noticeDate || ""); if (clear) setNtMsg(""); datePicked.current = false; setDate0(r.nextDelivery || nextSundayISO());   // switch the planner to the new delivery date
         setNotice(clear ? "Special delivery date removed. Customers get the normal next-Sunday delivery." : `Customers are now told that orders are delivered on ${longDate(r.noticeDate)} and are asked to confirm before ordering.`); }
    } catch (e) { setError("Could not save. Check your connection and try again."); }
    setStBusy(false);
  }
  async function saveStore(close) {
    if (stBusy) return;
    if (close && !stDate) { setError("Choose the date up to which the store stays closed."); return; }
    if (close && !window.confirm(`Close the store for all deliveries up to ${longDate(stDate)}?\nCustomers will see the closing message and will not be able to order.`)) return;
    setStBusy(true); setError(""); setNotice("");
    try {
      const r = await adminCall("delivery-store-set", key, { closed: close, date: stDate, message: stMsg.trim() });
      if (!r.success) fail(r);
      else { setStore(r); setStOpen(false); setNotice(close ? `Store closed up to ${longDate(r.date)}. The website shows the message now.` : "Store re-opened. Customers can order again."); }
    } catch (e) { setError("Could not save. Check your connection and try again."); }
    setStBusy(false);
  }

  const submitKey = async e => {
    e.preventDefault(); const k = input.trim(); if (!k || loggingIn) return;
    setLoggingIn(true); setError("");
    try {
      const r = await adminLogin(k);
      if (r && r.success) { if (r.role) setRole(r.role === "rep" ? "rep" : "admin"); if (r.name) setUserName(r.name); setMyZones(r.role === "rep" && r.zones ? r.zones : null); setInput(""); setKey(k); } else setError(r && r.error === "login_in_use" && r.wait ? `This login${r.who ? " (" + r.who + ")" : ""} is open on another device. If that was you, close the planner there or sign out. It frees itself in about ${r.wait} min, or ask the admin to release it.` : ERRORS[r && r.error] || "Could not log in. Please try again.");
    } catch (e2) { setError("Could not reach the server. Check your connection and try again."); }
    setLoggingIn(false);
  };

  useEffect(() => {
    if (!showForm || !key || customers) return undefined;
    let alive = true;
    adminCall("delivery-customers", key, {}).then(r => { if (alive) setCustomers(r && r.success ? r.customers : []); }).catch(() => { if (alive) setCustomers([]); });
    return () => { alive = false; };
  }, [showForm, key, customers]);
  // people typed so far in the lists on screen + the full customer list from the sheets, one per mobile + name
  const people = useMemo(() => {
    const seen = new Set(), out = [];
    const add = c => { const m = String(c.mobile || "").replace(/\D/g, "").slice(-10), k = m + "|" + norm(c.name); if (m.length !== 10 || !c.name || seen.has(k)) return; seen.add(k); out.push({ name: c.name, mobile: m, address: c.address || "", street: c.street || "" }); };
    allEntries.forEach(en => add({ name: en.name, mobile: en.mobile, address: en.address, street: en.street }));
    (customers || []).forEach(c => add({ name: c.name, mobile: c.mobile, address: composeAddress(c), street: c.street }));
    return out;
  }, [allEntries, customers]);
  const suggestions = useMemo(() => {
    const q = cq.trim(), d = q.replace(/\D/g, "");
    if (d.length >= 3 && d.length >= q.replace(/\s/g, "").length - 1) return people.filter(c => c.mobile.includes(d)).slice(0, 8);
    if (norm(q).length < 2) return [];
    const nq = norm(q);
    return people.map(c => ({ c, i: norm(c.name).indexOf(nq) })).filter(x => x.i >= 0).sort((a, b) => (a.i === 0 ? 0 : 1) - (b.i === 0 ? 0 : 1)).slice(0, 8).map(x => x.c);
  }, [cq, people]);
  const pickCustomer = c => {
    const st = c.street && STREET_OPTIONS.some(o => o.street === c.street) ? c.street : matchStreet(c.address);
    setF(old => ({ ...old, name: c.name, mobile: c.mobile, address: c.address || old.address, street: st || old.street, streetOther: st ? "" : old.streetOther }));
    if (st) setSq(st);
    setErrs({}); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); setCq(""); setCOpen(false); setTouched(true);
  };
  const resetForm = () => { setF(EMPTY); setQty({}); setPack({}); setTouched(false); setEditId(""); setEditWebId(""); setEditDate(""); setLegacy([]); setOrig({}); setErrs({}); setSq(""); setIq(""); };

  const street = f.street === OTHER_STREET && f.streetOther.trim() ? `Other – ${f.streetOther.trim()}` : f.street;
  async function save() {
    const e = validateEntry({ ...f, street: f.street }, items);
    setErrs(e);
    if (Object.keys(e).length) return;
    setSaving(true); setError(""); setNotice("");
    setWorking(editWebId ? "Saving your changes… please wait" : editId ? "Updating the order… please wait" : "Adding the order… please wait");
    try {
      const entry = {
        id: editWebId ? undefined : editId || undefined, deliveryDate: editWebId ? editDate : editDate || date,
        zone: f.pickup === "yes" ? HOME_PICKUP : f.street === OTHER_STREET ? UNASSIGNED : zoneOfStreet(f.street), street,
        name: f.name.trim(), mobile: f.mobile.trim(), address: f.address.trim(), items, deliveryCharge, payment: f.payment === "Paid" ? "Paid" : "COD", addOn: f.addOn.trim().slice(0, 200),
      };
      // a website order is never changed in the Orders sheet: its edited version is stored separately
      const r = editWebId ? await adminCall("delivery-order-edit", key, { orderId: editWebId, entry }) : await adminCall("delivery-save", key, { entry });
      if (!r.success) fail(r);
      else { if (!editId && !editWebId && r.movedFrom && r.entry && r.entry.deliveryDate && r.entry.deliveryDate !== date) { setDate0(r.entry.deliveryDate); }   // saved on the current delivery date (special date or next Sunday)
        setNotice(`${editId ? "Order updated" : "Order added"}${!editId && r.movedFrom ? " for " + longDate(r.entry.deliveryDate) : ""} (${tabLabel(entry.zone)}).${r.stockUpdated ? " Products sheet updated." : ""}${(r.notFoundInProducts || []).length ? ` Not found in the Products sheet: ${r.notFoundInProducts.join(", ")}.` : ""}`); resetForm(); setShowForm(false); setWorking("Updating the order list…"); await load(key, (!editId && !editWebId && r.entry && r.entry.deliveryDate) || date); }
    } catch (err) { setError("Could not save. Check your connection and try again."); }
    setSaving(false); setWorking("");
  }

  // Opens the order form with an order (hand-entered or website) to change
  function edit(en) {
    const isWeb = en.source === "website";
    const known = ZONES.some(z => z.streets.includes(en.street));
    const hasStreet = !!en.street;
    const other = known || !hasStreet ? "" : en.street.replace(/^Other – /, "").replace(OTHER_STREET, "");
    setF({ name: en.name, mobile: en.mobile, address: en.address, street: known ? en.street : hasStreet ? OTHER_STREET : "", streetOther: other, pickup: en.homePickup || en.zone === HOME_PICKUP ? "yes" : "no", payment: en.payment === "Paid" ? "Paid" : "COD", addOn: en.addOn || "" });
    setSq(known ? en.street : other); setIq("");
    const q = {}, o = {}, rest = [], pk = {};
    en.items.forEach(i => {
      const l = i.id ? LINES.find(x => x.id === i.id) : isWeb ? lineForItem(i, LINES) : null;
      const quantity = i.quantity > 0 ? i.quantity : qtyFromText(i.qtyText);
      const pm = l && packFromText(i.qtyText); if (pm) pk[l.id] = pm;
      if (l && quantity > 0) { q[l.id] = +((q[l.id] || 0) + quantity).toFixed(3); o[l.id] = { quantity: q[l.id], amount: (o[l.id] ? o[l.id].amount : 0) + i.amount }; }
      else rest.push({ id: "", name: i.name, quantity: quantity > 0 ? quantity : 1, qtyText: i.qtyText, amount: i.amount }); // not in the product list: kept as it is
    });
    setQty(q); setPack(pk); setOrig(o); setLegacy(rest);
    setCharge(en.deliveryCharge > 0 ? "yes" : "no"); setTouched(true); setEditId(en.id); setEditWebId(isWeb ? en.orderId : ""); setEditDate(en.deliveryDate || date);
    setErrs({});
    setNotice(isWeb ? `Editing website order #${en.orderId}. Your changes are kept in the planner only; the Orders sheet and the stock counts are not changed.` : "");
    setShowForm(true);
    window.scrollTo(0, 0);
  }

  // Back to the original website order (removes the planner's edited version)
  async function resetEdit(en) {
    if (!window.confirm(`Discard your changes to the order of ${en.name} and show the original website order?`)) return;
    if (working) return;
    setError(""); setNotice(""); setWorking(`Restoring the original order of ${en.name}… please wait`);
    try {
      const r = await adminCall("delivery-order-reset", key, { orderId: en.orderId });
      if (!r.success) fail(r); else { setNotice(`${en.name}: original website order restored.`); if (editId === en.id) resetForm(); setWorking("Updating the order list…"); await load(key, date); }
    } catch (err) { setError("Could not restore the original. Please try again."); }
    setWorking("");
  }

  // Move an order to another delivery week (admin). newDate "" = back to the order's own date (website orders only)
  async function reschedule(en, newDate) {
    if (working) return;
    setError(""); setNotice(""); setWorking(`Moving the order of ${en.name}… please wait`);
    try {
      const r = await adminCall("delivery-reschedule", key, en.source === "website" ? { orderId: en.orderId, date: newDate } : { id: en.id, date: newDate });
      if (!r.success) fail(r);
      else { setNotice(newDate ? `${en.name}: order moved to ${longDate(newDate)}.` : `${en.name}: back to the original delivery date.`); setMoveFor(""); setWorking("Updating the order list…"); await load(key, date); }
    } catch (err) { setError("Could not move the order. Please try again."); }
    setWorking("");
  }

  // Delete a website order from the planner (the Orders sheet, stock and analytics are not changed); the admin can restore it
  async function deleteWeb(en) {
    const paid = isPaidStatus(stat(en));
    if (!window.confirm(`Delete the website order #${en.orderId} of ${en.name}?${paid ? "\n\nNOTE: this order was paid online." : ""}\n\nIt disappears from the planner. The Orders sheet is not changed, and you can restore it from "Deleted orders".`)) return;
    if (working) return;
    setError(""); setNotice(""); setWorking(`Deleting the order of ${en.name}… please wait`);
    try {
      const r = await adminCall("delivery-order-delete", key, { orderId: en.orderId });
      if (!r.success) fail(r); else { setNotice(`Order #${en.orderId} deleted. You can restore it from "Deleted orders".`); setWorking("Updating the order list…"); await load(key, date); }
    } catch (err) { setError("Could not delete the order. Please try again."); }
    setWorking("");
  }
  async function purgeWeb(o) {
    if (!window.confirm(`DELETE FOREVER the website order #${o.orderId} of ${o.name}?\n\nIt is removed from the Orders sheet and cannot be restored.`)) return;
    if (!window.confirm(`Are you sure? Order #${o.orderId} (${rupee(o.total)}) will be permanently erased.`)) return;
    if (working) return;
    setError(""); setNotice(""); setWorking(`Deleting the order of ${o.name} permanently… please wait`);
    try {
      const r = await adminCall("delivery-order-purge", key, { orderId: o.orderId });
      if (!r.success) fail(r); else { setNotice(`Order #${o.orderId} permanently deleted.${r.stockUpdated ? " Products sheet updated." : ""}`); setWorking("Updating the order list…"); await load(key, date); }
    } catch (err) { setError("Could not delete the order. Please try again."); }
    setWorking("");
  }
  async function restoreWeb(o) {
    if (working) return;
    setError(""); setNotice(""); setWorking(`Restoring the order of ${o.name}… please wait`);
    try {
      const r = await adminCall("delivery-order-restore", key, { orderId: o.orderId });
      if (!r.success) fail(r); else { setNotice(`Order #${o.orderId} restored.`); setWorking("Updating the order list…"); await load(key, date); }
    } catch (err) { setError("Could not restore the order. Please try again."); }
    setWorking("");
  }

  // Choose (or clear, when o is null) the street of a website order; saved in the "Delivery Street Map" sheet
  async function assign(en, o) {
    if (working) return;
    setError(""); setNotice("");
    setWorking(o ? `Saving the street for ${en.name}… please wait` : `Restoring the automatic street for ${en.name}… please wait`);
    try {
      const r = await adminCall("delivery-assign", key, { orderId: en.orderId, street: o ? o.street : "", zone: o ? o.zone : "" });
      if (!r.success) fail(r);
      else { setNotice(o ? `Street set for ${en.name} (${o.zone}).` : `${en.name}: back to the automatic street.`); setAssignFor(""); setAq(""); setWorking("Updating the order list…"); await load(key, date); }
    } catch (err) { setError("Could not save the street. Please try again."); }
    setWorking("");
  }

  async function remove(en) {
    if (!window.confirm(`Delete the order of ${en.name}?`)) return;
    if (working) return;
    setError(""); setNotice(""); setWorking(`Deleting the order of ${en.name}… please wait`);
    try {
      const r = await adminCall("delivery-delete", key, { id: en.id });
      if (!r.success) fail(r); else { setNotice(`Order deleted.${r.stockUpdated ? " Products sheet updated." : ""}`); if (editId === en.id) resetForm(); setWorking("Updating the order list…"); await load(key, date); }
    } catch (e) { setError("Could not delete. Please try again."); }
    setWorking("");
  }

  async function downloadDoc() {
    if (!allEntries.length) { setError("There are no orders for this date to export."); return; }
    setExporting(true); setError("");
    try {
      const { deliveryDocBlob } = await import("./deliveryDoc.js"); // loaded only now
      const blob = await deliveryDocBlob({ entries: allEntries, date });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `kayal-delivery-plan-${date}.docx`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) { setError("Could not create the Word document."); }
    setExporting(false);
  }

  const signOut = () => { adminLogout(key); setKey(""); setEntries([]); setWebOrders([]); setNotice(""); resetForm(); };
  return (
    <div className={"dp" + (working ? " dp-busy" : "")} aria-busy={working ? "true" : undefined}>
      {key && (
        <PortalBanner title="Delivery Planner" name={userName || (rep ? "Salesman" : "Admin")} onSignOut={signOut}
          below={rep && myZones ? <div className="dp-myzones">Your zones: <b>{myZones.map(zoneLabel).join(" · ")}</b></div> : null}>
          <PortalButton icon="refresh" label="Refresh" spin={loading} onClick={() => load(key, date)} disabled={loading} />
          {!rep && <PortalLink emoji="📊" label="Analytics" href="#admin" />}
          {!rep && <PortalButton emoji="👥" label="Salesman logins" onClick={toggleSalesmen} aria-expanded={relOpen} />}
          <PortalLink emoji="🛍" label="Shop" href="#" />
        </PortalBanner>
      )}
      {key && !rep && relOpen && (
        <div className="dp-card dp-salesmen" role="region" aria-label="Salesman logins">
          <b>👥 Salesman logins</b>
          {!salesmen && <p className="dp-hint">Loading…</p>}
          {salesmen && salesmen.length === 0 && <p className="dp-hint">No salesman login is set up yet. Add a Script property named <code>SALESMAN_Name</code> with his password.</p>}
          {salesmen && salesmen.map(m => (
            <div key={m.id} className="dp-salesman">
              <span><b>{m.name}</b> · {m.active ? <span className="dp-on">🟢 logged in now{m.ago != null ? ` · active ${m.ago < 1 ? "just now" : m.ago + " min ago"}` : ""}</span> : <span className="dp-off">⚪ not logged in</span>}</span>
              {m.clash && m.clash.length > 0 && <small className="dp-clash" role="alert">⚠ Same password as {m.clash.join(", ")}. Neither can log in. Change one in Script properties ({m.id === "legacy" ? "DELIVERY_KEY" : "SALESMAN_" + m.id}).</small>}
              {m.active && <button type="button" className="btn ghost sm" onClick={() => releaseRep(m)} aria-label={`Release the login of ${m.name}`}>🔓 Release</button>}
              <fieldset className="dp-zsel">
                <legend>Zones for {m.name}</legend>
                {ALL_ZONES.map(z => { const cur = zDraft[m.id] || m.zones || ALL_ZONES; return (
                  <label key={z} className="dp-zopt"><input type="checkbox" checked={cur.includes(z)} onChange={e => setZDraft(d => ({ ...d, [m.id]: e.target.checked ? [...cur, z] : cur.filter(x => x !== z) }))} /> {zoneLabel(z)}</label>
                ); })}
                {zDraft[m.id] && <button type="button" className="btn sm" onClick={() => saveZones(m)}>Save zones</button>}
              </fieldset>
            </div>
          ))}
          {salesmen && salesmen.some(m => m.active) && <small className="dp-hint">Release only if his phone is lost or switched off. He is signed out and can log in again.</small>}
        </div>
      )}

      {!key && <PortalLogin subtitle="Delivery Planner · Login" input={input} setInput={setInput} onSubmit={submitKey} busy={loggingIn} error={error} inputId="dp-key" />}

      {key && error && <div className="dp-error" role="alert">{error}</div>}
      {notice && <div className="dp-ok" role="status">{notice}</div>}
      {payAsk && <div className="dp-ok" role="status">💬 Payment link for <b>{payAsk.name}</b> is ready: <a className="btn sm" href={payAsk.url} target="_blank" rel="noreferrer" onClick={() => setPayAsk(null)}>Open WhatsApp</a> <button type="button" className="btn ghost sm" onClick={() => setPayAsk(null)}>✕</button></div>}
      {key && showTop && <button type="button" className="dp-top" onClick={toTop} aria-label="Scroll to top"><span aria-hidden="true">↑</span><small>Top</small></button>}
      {working && <div className="dp-working" role="status" aria-live="polite"><span className="dp-spin" aria-hidden="true" />{working}</div>}

      {key && (
        <>
          {!rep && (
          <section className={"dp-store" + (store && store.active ? " closed" : "")} aria-label="Store open or closed">
            <button type="button" className="dp-storebar" onClick={() => setStOpen(v => !v)} aria-expanded={stOpen} aria-controls="dp-storebody">
              <span>{!store ? "Store status…" : store.active ? <>🔴 <b>Store CLOSED</b> up to {longDate(store.date)}</> : <>🟢 <b>Store open</b></>}</span>
              <span className="dp-storetoggle">{stOpen ? "Hide ▲" : store && store.active ? "Manage ▼" : "Close the store ▼"}</span>
            </button>
            {stOpen && (
              <div className="dp-card dp-storebody" id="dp-storebody">
                {!store && <p className="dp-hint">Loading… (if this stays, paste the latest google-apps-script.gs and deploy a new version.)</p>}
                {store && store.active && <p className="dp-hint">Customers see the closing message and cannot order for deliveries up to <b>{longDate(store.date)}</b>. It opens again by itself after that date.</p>}
                {store && store.closed && !store.active && <p className="dp-hint">The chosen closing date ({longDate(store.date)}) has passed, so the store is open again.</p>}
                <label htmlFor="dp-stdate">Closed for deliveries up to (date)</label>
                <input id="dp-stdate" type="date" value={stDate} onChange={e => setStDate(e.target.value)} />
                <label htmlFor="dp-stmsg">Message for customers <small>(optional – leave empty to use the standard one)</small></label>
                <textarea id="dp-stmsg" rows={2} maxLength={300} value={stMsg} onChange={e => setStMsg(e.target.value)} placeholder="Due to unforeseen circumstances, we shall resume operation/service by next week." />
                <div className="dp-storebtns">
                  <button type="button" className="btn danger sm" disabled={stBusy || !store} onClick={() => saveStore(true)}>{stBusy ? "Saving…" : store && store.active ? "Update closing" : "Close the store"}</button>
                  {store && store.closed && <button type="button" className="btn sm" disabled={stBusy} onClick={() => saveStore(false)}>Re-open the store now</button>}
                </div>
                <hr className="dp-sep" />
                <h4 className="dp-subh">📅 Special delivery date</h4>
                <p className="dp-hint">The store stays open, but orders can only be delivered on a later date (a function / event). Customers see a notice and must accept the date before they order.</p>
                {store && store.noticeDate && <p className="dp-hint"><b>Active:</b> deliveries on {longDate(store.noticeDate)}. It ends by itself after that date.</p>}
                <label htmlFor="dp-ntdate">Delivery date for new orders</label>
                <input id="dp-ntdate" type="date" min={store && (store.normalDelivery || store.nextDelivery) ? (store.normalDelivery || store.nextDelivery) : undefined} value={ntDate} onChange={e => setNtDate(e.target.value)} />
                <label htmlFor="dp-ntmsg">Reason shown to customers <small>(optional)</small></label>
                <textarea id="dp-ntmsg" rows={2} maxLength={300} value={ntMsg} onChange={e => setNtMsg(e.target.value)} placeholder="Due to a family function, deliveries this week will be on Sunday 27 December." />
                <div className="dp-storebtns">
                  <button type="button" className="btn sm" disabled={stBusy || !store} onClick={() => saveNotice(false)}>{stBusy ? "Saving…" : store && store.noticeDate ? "Update date" : "Set the date"}</button>
                  {store && store.noticeDate && <button type="button" className="btn ghost sm" disabled={stBusy} onClick={() => saveNotice(true)}>Remove (normal Sunday)</button>}
                </div>
              </div>
            )}
          </section>
          )}
          {!rep && <div className="dp-card dp-date">
            <label htmlFor="dp-date">Delivery date</label>
            <input id="dp-date" type="date" value={date} onChange={e => e.target.value && setDate(e.target.value)} />
            <b>{longDate(date)}</b>
            {chipDates.length > 0 && (
              <div className="dp-chips">
                {chipDates.map(d => <button key={d.date} className={"dp-chip" + (d.date === date ? " on" : "")} onClick={() => setDate(d.date)}>{d.date.slice(5)} ({d.count})</button>)}
              </div>
            )}
          </div>}

          {!rep && (<>
          <button type="button" className={"btn sm" + (showForm ? " ghost" : "")} style={{ margin: "14px 0 4px" }} onClick={() => setShowForm(v => !v)} aria-expanded={showForm}>
            {showForm ? "− Hide the order form" : "＋ Add a hand-entered order (phone / WhatsApp)"}
          </button>
          {showForm && (
            <>
              <h2 className="dp-h">{editId ? (editWebId ? `Edit website order #${editWebId}` : "Edit order") : "New order"}</h2>
            <div className="dp-card dp-form">
              <div className="dp-find">
                <label htmlFor="dp-find">🔎 Find an existing customer <small>(name or mobile)</small></label>
                <input id="dp-find" value={cq} autoComplete="off" aria-expanded={cOpen && suggestions.length > 0} aria-controls="dp-find-list" placeholder="Type a name or a mobile number…"
                  onChange={e => { setCq(e.target.value); setCOpen(true); }} onBlur={() => setTimeout(() => setCOpen(false), 180)} />
                {cOpen && suggestions.length > 0 && (
                  <ul className="dp-suggest" id="dp-find-list" role="listbox">
                    {suggestions.map(c => (
                      <li key={c.mobile + c.name} role="option"><button type="button" onMouseDown={e => e.preventDefault()} onClick={() => pickCustomer(c)}><b>{c.name}</b> · {c.mobile}<small>{c.address}</small></button></li>
                    ))}
                  </ul>
                )}
                {cq.trim().length >= 2 && cOpen && suggestions.length === 0 && <small className="dp-hint">{customers ? "No matching customer. Fill in the details below." : "Loading customers…"}</small>}
              </div>

              <label htmlFor="dp-name">Customer name *</label>
              <input id="dp-name" value={f.name} onChange={up("name")} autoComplete="off" />
              {errs.name && <div className="dp-err">{errs.name}</div>}

              <label htmlFor="dp-mobile">Mobile *</label>
              <input id="dp-mobile" value={f.mobile} onChange={e => { setF({ ...f, mobile: e.target.value.replace(/\D/g, "").slice(0, 10) }); clearErr("mobile"); }} inputMode="numeric" autoComplete="off" />
              {errs.mobile && <div className="dp-err">{errs.mobile}</div>}

              <label htmlFor="dp-address">Address *</label>
              <textarea id="dp-address" rows={2} value={f.address} onChange={up("address")} placeholder="House / door no., landmark" />
              {errs.address && <div className="dp-err">{errs.address}</div>}

              <label htmlFor="dp-street">{f.pickup === "yes" ? "Street (optional for a home pickup)" : "Street (zone) *"}</label>
              <Combo id="dp-street" value={sq} onChange={typeStreet} options={streetOptions} onPick={pickStreet} placeholder="Type a street or zone, e.g. siva, thaika, zone 2" invalid={!!errs.street} emptyText="No street found" />
              {f.street && <small className="dp-zone">Zone: <b>{f.street === OTHER_STREET ? UNASSIGNED : zoneOfStreet(f.street)}</b>{f.street === OTHER_STREET ? " (street not in the list)" : ""}</small>}
              {errs.street && <div className="dp-err">{errs.street}</div>}

              <label htmlFor="dp-itemq">Items * <small className="dp-hint">type a name (Tamil or English) and press Enter / tap to add</small></label>
              <Combo id="dp-itemq" value={iq} onChange={setIq} options={itemOptions} onPick={pickItem} placeholder="Type an item, e.g. brain, மூளை, beef" invalid={!!errs.items} emptyText="No item found" />
              <div className="dp-items">
                {!addedLines.length && !legacy.length && <div className="dp-none">No items added yet.</div>}
                {addedLines.map(l => {
                  const q = qty[l.id] || 0;
                  return (
                    <div className="dp-item on" key={l.id}>
                      <div className="dp-iname"><b>{l.name}</b><small>{lineHint(l)}</small></div>
                      {l.kind === "kg" && q >= 0.5 && (
                        <div className="dp-pack" role="group" aria-label={`Packing of ${l.name}`}>
                          <span>📦 Pack as</span>
                          <button type="button" className={!packOk(q, pack[l.id]) ? "on" : ""} aria-pressed={!packOk(q, pack[l.id])} onClick={() => setLinePack(l, 0)}>No split</button>
                          {PACKS.map(pk => <button key={pk.v} type="button" disabled={!packOk(q, pk.v)} className={packOk(q, pack[l.id]) && pack[l.id] === pk.v ? "on" : ""} aria-pressed={pack[l.id] === pk.v} onClick={() => setLinePack(l, pk.v)}>{packShort(q, pk.v)}</button>)}
                        </div>
                      )}
                      <div className="dp-ctl">
                        <div className="dp-qty">
                          <button type="button" aria-label={`Decrease ${l.name}`} onClick={() => setLineQty(l, decQty(l, q))}>−</button>
                          <span>{fmtQty(l, q)}</span>
                          <button type="button" aria-label={`Increase ${l.name}`} onClick={() => setLineQty(l, incQty(l, q))}>+</button>
                        </div>
                        <button type="button" className="dp-rm" aria-label={`Remove ${l.name}`} onClick={() => setLineQty(l, 0)}>✕</button>
                      </div>
                    </div>
                  );
                })}
                {legacy.map((it, k) => (
                  <div className="dp-item on" key={`old-${k}`}>
                    <div className="dp-iname"><b>{it.name}</b><small>{it.qtyText} · {rupee(it.amount)} · not in the product list (kept as ordered)</small></div>
                    <div className="dp-ctl"><button type="button" className="dp-rm" aria-label={`Remove ${it.name}`} onClick={() => setLegacy(legacy.filter((_, i) => i !== k))}>✕</button></div>
                  </div>
                ))}
              </div>
              {errs.items && <div className="dp-err">{errs.items}</div>}

              {!editWebId && (<>
                <label htmlFor="dp-week">Delivery week:</label>
                <select id="dp-week" value={editDate || date} onChange={e => setEditDate(e.target.value)}>
                  {weekChoices(editDate, date).map(d => <option key={d} value={d}>{longDate(d)}{d === date ? " (this planner date)" : ""}</option>)}
                </select>
              </>)}

              <label htmlFor="dp-addon">Add On: <small>(optional)</small></label>
              <input id="dp-addon" value={f.addOn} onChange={up("addOn")} maxLength={200} autoComplete="off" placeholder="e.g. Need extra bones, Nurai, clean the liver…" />

              <fieldset className="dp-charge">
                <legend>Payment</legend>
                <label className={"dp-radio" + (f.payment !== "Paid" ? " on" : "")}>
                  <input type="radio" name="dp-payment" checked={f.payment !== "Paid"} onChange={() => setF({ ...f, payment: "COD" })} /> COD – collect
                </label>
                <label className={"dp-radio" + (f.payment === "Paid" ? " on" : "")}>
                  <input type="radio" name="dp-payment" checked={f.payment === "Paid"} onChange={() => setF({ ...f, payment: "Paid" })} /> Already paid
                </label>
              </fieldset>

              <fieldset className="dp-charge">
                <legend>Is Home pickup?</legend>
                <label className={"dp-radio" + (f.pickup === "yes" ? " on" : "")}>
                  <input type="radio" name="dp-pickup" checked={f.pickup === "yes"} onChange={() => setF({ ...f, pickup: "yes" })} /> Yes
                </label>
                <label className={"dp-radio" + (f.pickup !== "yes" ? " on" : "")}>
                  <input type="radio" name="dp-pickup" checked={f.pickup !== "yes"} onChange={() => setF({ ...f, pickup: "no" })} /> No
                </label>
                <small>Home pickup orders are listed under "Home Pickup", whatever the street, and have no delivery charge.</small>
              </fieldset>

              <fieldset className="dp-charge">
                <legend>Delivery charge applicable?</legend>
                <label className={"dp-radio" + (chargeOn === "yes" ? " on" : "")}>
                  <input type="radio" name="dp-charge" disabled={f.pickup === "yes"} checked={chargeOn === "yes"} onChange={() => { setCharge("yes"); setTouched(true); }} /> Yes (+{rupee(DELIVERY_CHARGE)})
                </label>
                <label className={"dp-radio" + (chargeOn === "no" ? " on" : "")}>
                  <input type="radio" name="dp-charge" disabled={f.pickup === "yes"} checked={chargeOn === "no"} onChange={() => { setCharge("no"); setTouched(true); }} /> No
                </label>
                <small>Website rule: {rupee(DELIVERY_CHARGE)} when the items are worth less than {rupee(FREE_DELIVERY_FROM)}. This is only a suggestion; choose what applies.</small>
              </fieldset>

              <div className="dp-sum">
                <div><span>Items value</span><span>{rupee(subtotal)}</span></div>
                <div><span>Delivery charge</span><span>{rupee(deliveryCharge)}</span></div>
                <div className="t"><span>Total</span><span>{rupee(total)}</span></div>
              </div>

              <div className="dp-actions">
                <button className="btn" type="button" disabled={saving} onClick={save}>{saving ? "Saving…" : editId ? "Save changes" : "Add order"}</button>
                {(editId || subtotal > 0 || f.name) && <button className="btn ghost" type="button" disabled={saving} onClick={() => { resetForm(); if (editId) setShowForm(false); }}>{editId ? "Cancel edit" : "Clear form"}</button>}
              </div>
            </div>
            </>
          )}

          </>)}

          {!rep && deletedWeb.length > 0 && (
            <div className="dp-deleted">
              <button type="button" className="btn ghost sm" onClick={() => setShowDel(v => !v)} aria-expanded={showDel}>🗑 Deleted orders ({deletedWeb.length}) {showDel ? "▴" : "▾"}</button>
              {showDel && (
                <ul>
                  {deletedWeb.map(o => (
                    <li key={o.orderId}>
                      <span><b>{o.name || "—"}</b> · #{o.orderId}{o.mobile ? ` · ${o.mobile}` : ""} · {rupee(o.total)}</span>
                      <span className="dp-delact">
                        <button type="button" className="btn sm" onClick={() => restoreWeb(o)}>↩ Restore</button>
                        <button type="button" className="btn danger sm" onClick={() => purgeWeb(o)}>Delete forever</button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="dp-listhead">
            <h2 className="dp-h">Orders by zone <small>({allEntries.length} · {rupee(groups.reduce((s, g) => s + g.total, 0))})</small>{rep && <small className="dp-repdate">Delivery: <b>{longDate(date)}</b></small>}</h2>
            <span>
              {!rep && (<>
              <button className={"btn ghost sm dp-ico" + (exporting ? " on" : "")} onClick={downloadDoc} disabled={exporting || !allEntries.length} aria-label="Download Word document (.docx)" title="Download Word (.docx)">{exporting ? "…" : <Icon n="word" />}</button>{" "}
              <button className={"btn ghost sm dp-ico" + (showStickers ? " on" : "")} onClick={() => setShowStickers(v => !v)} disabled={!allEntries.length} aria-pressed={showStickers} aria-label="Stickers (5 cm)" title="Stickers (5 cm)"><Icon n="tag" /></button>{" "}
              </>)}
            </span>
          </div>

          {warn && <div className="dp-error" role="alert">{warn}</div>}
          {!rep && allEntries.length > 0 && (
            <div className="dp-find dp-findorder">
              <label htmlFor="dp-oq">🔎 Find an order to edit <small>(name, mobile, order no. or street)</small></label>
              <div className="dp-findrow">
                <input id="dp-oq" value={oq} autoComplete="off" aria-expanded={oOpen && orderHits.length > 0} aria-controls="dp-oq-list" placeholder="Type a name, mobile number, order no. or street…"
                  onChange={e => { setOq(e.target.value); setOOpen(true); }} onBlur={() => setTimeout(() => setOOpen(false), 180)} />
                {oq && <button type="button" className="btn ghost sm" onClick={() => { setOq(""); setOOpen(false); }} aria-label="Clear search">✕</button>}
              </div>
              {oOpen && oqOn && orderHits.length > 0 && (
                <ul className="dp-suggest" id="dp-oq-list" role="listbox">
                  {orderHits.slice(0, 8).map(en => (
                    <li key={en.id} role="option"><button type="button" onMouseDown={e => e.preventDefault()} onClick={() => { setOOpen(false); setOq(""); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); edit(en); }}>
                      <b>{en.name}</b> · {en.mobile}{isDelivered(en) ? " · ✔ delivered" : ""}
                      <small>{en.source === "website" ? `Website #${en.orderId}` : "Hand-entered"} · {en.zone === HOME_PICKUP ? "Home Pickup" : (en.street || en.zone)} · {rupee(en.total)} · tap to edit</small>
                    </button></li>
                  ))}
                  {orderHits.length > 8 && <li className="dp-more">…and {orderHits.length - 8} more. They are all listed below.</li>}
                </ul>
              )}
              {oqOn && <small className="dp-hint">{orderHits.length ? `Showing ${orderHits.length} matching order${orderHits.length === 1 ? "" : "s"} from every zone below. ` : "No order matches. "}Clear the box to see the zone tabs again.</small>}
            </div>
          )}
          {!rep && <div className="dp-source">{webEntries.length} website order{webEntries.length === 1 ? "" : "s"} (Orders sheet) · {entries.length} hand-entered. Streets are read from each order's address, with the landmark added to it.</div>}
          {!groups.length && !loading && <div className="dp-card">No orders for this date yet.</div>}
          {showStickers && <Stickers entries={groups.flatMap(g => g.entries)} dateLabel={longDate(date)} onClose={() => setShowStickers(false)} />}
          {toast && (
            <button type="button" className="dp-toast" onClick={showNew} aria-live="polite">
              <span className="dp-toast-ic" aria-hidden="true">🛒</span>
              <span><b>New order</b><br />{toast.text}</span>
            </button>
          )}
          {newCount > 0 && (
            <div className="dp-newbar" role="status">
              🔔 <b>{newCount} new order{newCount === 1 ? "" : "s"}</b> – tap an order to mark it as seen.
              <button className="btn ghost sm" onClick={showNew}>Show</button>
              <button className="btn ghost sm" onClick={() => markSeen(allEntries.filter(isNew).map(en => en.orderId))}>Mark all as seen</button>
            </div>
          )}
          {allEntries.length > 0 && (() => {
            const n = allEntries.length, dl = allEntries.filter(en => delState(en) === "delivered").length, un = allEntries.filter(en => delState(en) === "undelivered").length, pe = n - dl - un;
            const pc = x => (x * 100 / n);
            return (
              <div className="dp-card dp-prog" aria-label="Delivery progress">
                <div className="dp-progtop"><b>🛵 Delivery progress</b><span>{Math.round(pc(dl))}% delivered</span></div>
                <div className="dp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={dl} aria-label={`${dl} of ${n} orders delivered`}>
                  <i className="ok" style={{ width: pc(dl) + "%" }} /><i className="no" style={{ width: pc(un) + "%" }} />
                </div>
                <div className="dp-proglg"><span className="ok">✔ Delivered {dl}</span><span className="no">✖ Not delivered {un}</span><span className="pe">⏳ Pending {pe}</span><span>of {n} orders</span></div>
                {!rep && flow.all.amount > 0 && (<>
                  <div className="dp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={flow.all.amount} aria-valuenow={flow.collected.amount} aria-label="Money collected"><i className="ok" style={{ width: (flow.collected.amount * 100 / flow.all.amount) + "%" }} /></div>
                  <div className="dp-proglg"><span className="ok">💰 Collected {rupee(flow.collected.amount)}</span><span className="pe">To collect {rupee(flow.toCollect.amount)}</span><span>of {rupee(flow.all.amount)}</span></div>
                </>)}
              </div>
            );
          })()}
          {!rep && groups.length > 0 && (
            <TabScroller dep={tabs.length + ":" + allEntries.length} active={activeTab}>
              {tabs.map(t => (
                <button key={t} type="button" role="tab" aria-selected={activeTab === t} className={"dp-tab" + (activeTab === t ? " on" : "")} onClick={() => setTab(t)}>
                  {tabLabel(t)}<span className="n">{t === STATUS_TAB ? allEntries.length : t === TOTALS_TAB ? totals.filter(x => !x.child).length : t === CASH_TAB ? flow.toCollect.count : t === MAP_TAB ? allEntries.filter(en => !isDelivered(en)).length : tabCount(t)}</span>{t !== TOTALS_TAB && t !== CASH_TAB && t !== MAP_TAB && newIn(t) > 0 && <span className="dp-newbadge" title="New orders">{newIn(t)} new</span>}
                </button>
              ))}
            </TabScroller>
          )}
          {groups.length > 0 && !special && (
            <div className="dp-folderbody"><div className="dp-subtabs" role="tablist" aria-label="Zones">
              {subTabs.filter(z => z !== UNASSIGNED || (fBy[z] && fBy[z].count > 0)).map(z => {
                const g = fBy[z], n = g ? g.count : 0;
                return (
                  <button key={z} type="button" role="tab" aria-selected={!oqOn && activeZone === z} className={"dp-subtab" + (!oqOn && activeZone === z ? " on" : "") + (n === 0 ? " zero" : "") + (z === UNASSIGNED ? " warn" : "")} onClick={() => { setZt(z); setOq(""); }}>
                    {z === HOME_PICKUP ? "🏠 Home pickup" : z === UNASSIGNED ? "Unassigned" : z}<span className="n">{n}</span>
                  </button>
                );
              })}
            </div></div>
          )}
          {activeTab === STATUS_TAB && groups.length > 0 && (() => {
            const n = f => statusRows.filter(f).length, amt = f => statusRows.filter(f).reduce((t, r) => t + (+r.en.total || 0), 0);
            const rows = statusRows.filter(r => (stD === "all" || r.ds === stD) && true);
            return (
              <section className="dp-card dp-status" aria-label="Order status">
                                <div className="dp-stpillbar" role="group" aria-label="Filter by delivery status">
                  {[["delivered", "✔ Delivered"], ["undelivered", "✖ Not delivered"], ["pending", "⏳ Pending"]].map(([k, l]) => (
                    <button key={k} type="button" aria-pressed={stD === k} className={"dp-stpb " + k + (stD === k ? " on" : "")} onClick={() => setStD(stD === k ? "all" : k)}>{l}<b>{n(r => r.ds === k)}</b></button>
                  ))}
                </div>
                {rows.length === 0 && <p className="dp-hint">No orders match this filter.</p>}
                <ul className="dp-stlist">
                  {rows.map(({ en, zone, ds, paid }) => (
                    <li key={en.id} className={"dp-strow2 " + ds}>
                      <div className="dp-sthead">
                        <b>{en.name}</b>
                        <a className="dp-call" href={`tel:+91${en.mobile}`} aria-label={`Call ${en.name}`}>📞 {en.mobile}</a>
                      </div>
                      <div className="dp-stwhere">{zone === HOME_PICKUP ? "🏠 Home pickup" : zone}{en.street ? " · " + en.street : ""} · {rupee(en.total)}</div>
                      <div className="dp-storder">Order ID: <b>{orderRef(en)}</b></div>
                      <div className="dp-stpills">
                        {ds === "delivered" && <span className="dp-pill del">✔ Delivered</span>}
                        {ds === "undelivered" && <span className="dp-pill und">❌ {UND_REASONS[payMap["UND:" + en.id]]}</span>}
                        {ds === "pending" && <span className="dp-pill pen">⏳ Pending</span>}
                        <span className={"dp-pill " + (needSet(en) ? "coll" : paid ? "paid" : "coll")}>{needSet(en) ? "⚠ Pay status not set" : PAY_LABEL[stat(en)] || stat(en)}</span>
                      </div>
                      <div className="dp-stact">
                        {!paid && (
                          <div className="dp-markpaid">
                            <span>Mark as paid:</span>
                            <button type="button" className="btn ghost sm" onClick={() => onPayChange(en, "GPAY-PAID")} aria-label={`Mark ${en.name} as GPAY-PAID`}>📲 GPAY-PAID</button>
                            <button type="button" className="btn ghost sm" onClick={() => onPayChange(en, "CASH-PAID")} aria-label={`Mark ${en.name} as CASH-PAID`}>💵 CASH-PAID</button>
                          </div>
                        )}
                        {ds === "delivered" && <button type="button" className="btn ghost sm" onClick={() => setDelivered(en, false)}>↩ Undo delivered</button>}
                        {ds === "delivered" && (paid ? canThank(en) : canRequestPay(en)) && <button type="button" className="btn sm" onClick={() => askPay(en)}>{paid ? "💬 Send thanks note" : "💬 Send payment link"}</button>}
                        {ds === "undelivered" && <button type="button" className="btn ghost sm" onClick={() => setUndelivered(en, "")}>↩ Clear reason</button>}
                        {ds !== "delivered" && <button type="button" className="btn sm dp-markdel" onClick={() => tryDeliver(en)}>✓ Mark delivered</button>}
                      </div>
                      {needHint === en.id && needSet(en) && <div className="dp-needpay" role="alert">⚠ Set the payment status in the Orders tab first, then mark delivered.</div>}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })()}
          {activeTab === MAP_TAB && groups.length > 0 && <MapView entries={allEntries} isDelivered={isDelivered} isPaid={en => isPaidStatus(stat(en))} rupee={rupee} pinPos={pinPos} onPlace={placePin} onReset={resetPin} codes={codes} onCode={saveCode} />}
          {activeTab === CASH_TAB && groups.length > 0 && (
            <section className="dp-card dp-cash" aria-label="Cash flow">
              <h3>💰 Cash flow · {longDate(date)}</h3>
              <div className="dp-cashtop">
                <div className="ok"><small>Collected so far</small><b>{rupee(flow.collected.amount)}</b><span>{flow.collected.count} order{flow.collected.count === 1 ? "" : "s"}</span></div>
                <div className="due"><small>Still to collect</small><b>{rupee(flow.toCollect.amount)}</b><span>{flow.toCollect.count} order{flow.toCollect.count === 1 ? "" : "s"}</span></div>
                <div><small>All orders</small><b>{rupee(flow.all.amount)}</b><span>{flow.all.count} order{flow.all.count === 1 ? "" : "s"}</span></div>
              </div>
              {!rep && <ProfitLoss date={date} sales={flow.all.amount} collected={flow.collected.amount} call={(type, payload) => adminCall(type, key, payload)} rupee={rupee} />}
              <table>
                <thead><tr><th>Status</th><th>Orders</th><th>Amount</th></tr></thead>
                <tbody>{flow.rows.map(r => <tr key={r.key} className={isPaidStatus(r.key) ? "paid" : "pend"}><td>{PAY_LABEL[r.key]}{r.key === PREPAID && <small> (before delivery)</small>}</td><td>{r.count}</td><td><b>{rupee(r.amount)}</b></td></tr>)}</tbody>
              </table>
              <h4>By zone</h4>
              <table>
                <thead><tr><th>Zone</th><th>Collected</th><th>To collect</th></tr></thead>
                <tbody>{flow.zones.map(z => <tr key={z.zone}><td>{z.zone === HOME_PICKUP ? "🏠 Home Pickup" : z.zone}<small> · {z.orders}</small></td><td>{rupee(z.collected)}</td><td>{rupee(z.toCollect)}</td></tr>)}</tbody>
              </table>
              <h4>Customers still to pay ({flow.pending.length})</h4>
              {flow.pending.length === 0 ? <p className="dp-hint">Everything is collected. 🎉</p> : (
                <ul className="dp-duelist">
                  {flow.pending.map(({ en, status }) => (
                    <li key={en.id}><span><b>{en.name}</b> · <a className="dp-call" href={`tel:+91${en.mobile}`}><span aria-hidden="true">📞</span> {en.mobile}</a><small> · {en.zone === HOME_PICKUP ? "Home Pickup" : en.zone} · {status}</small></span><b>{rupee(en.total)}</b></li>
                  ))}
                </ul>
              )}
              <p className="dp-hint">Updates by itself whenever a status is changed (this page refreshes every 20 seconds).</p>
              <div className="dp-totals-actions"><button className="btn sm" onClick={async () => setNotice((await copyText(cashText)) ? "Cash flow copied." : "Could not copy. Select the numbers and copy them by hand.")}>📋 Copy summary</button></div>
            </section>
          )}
          {activeTab === TOTALS_TAB && groups.length > 0 && (
            <section className="dp-card dp-totals" aria-label="Item totals for the supplier">
              <h3>📦 Items needed · {longDate(date)}</h3>
              <table>
                <thead><tr><th className="dp-no">No.</th><th>Item</th><th>Total</th></tr></thead>
                <tbody>
                  {totalsView.flatMap(t => [...(t.cutsOnly ? [] : [t]), ...(t.parts || []), ...(t.splitRows ? [{ key: "split-hdr", hdr: true, child: true }, ...t.splitRows] : [])]).map((t, i, all) => (
                    t.hdr ? <tr key="split-hdr" className="dp-splithdr"><td></td><td colSpan={2}>Asked in the add-on / order notes</td></tr> :
                    <tr key={(t.child ? "c-" : "") + t.key} className={t.group ? "dp-grouprow" : t.split ? "dp-splitrow" : t.child ? "dp-childrow" : undefined}>
                      <td className="dp-no">{t.child ? "" : all.slice(0, i + 1).filter(x => !x.child).length}</td>
                      <td>{t.split ? "• " : t.child ? "↳ " : ""}{t.name}{t.split && t.who.map(w => <small className="dp-who" key={w.id}>{w.name} – “{w.note}”{w.kg > 0 ? ` · ${qtyLabel({ kind: "kg", quantity: w.kg })}` : " · no meat weight in the order"}</small>)}</td>
                      {t.split
                        ? <td><b>{t.quantity > 0 ? qtyLabel(t) : "no meat weight in the order"}</b><small className="dp-ords"> · {t.orders} order{t.orders === 1 ? "" : "s"}</small></td>
                        : <td><b>{qtyLabel(t)}</b>{t.kind === "kg" && <small> ({t.quantity} kg)</small>}<small className="dp-ords"> · {t.orders} order{t.orders === 1 ? "" : "s"}</small></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="dp-hint">All {allEntries.length} orders of this date are included (website, hand-entered and home pickup).</p>
              <div className="dp-totals-actions">
                <button className="btn sm" onClick={async () => setNotice((await copyText(totalsText)) ? "Item list copied. Paste it in a message to the supplier." : "Could not copy. Select the list and copy it by hand.")}>📋 Copy list</button>{" "}
                <a className="btn sm" href={`https://wa.me/?text=${encodeURIComponent(totalsText)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
              </div>
            </section>
          )}
          {activeTab === TOTALS_TAB && groups.length > 0 && !rep && (
            <SupplierBill date={date} longDate={longDate} totals={rawTotals} call={(type, payload) => adminCall(type, key, payload)} copyText={copyText} onNotice={setNotice} onError={setError} />
          )}
          {groups.length > 0 && !special && !shown.length && <div className="dp-card">{oqOn ? `No order matches “${oq.trim()}” on this date.` : `No pending ${activeZone === HOME_PICKUP ? "home pickup" : activeZone} orders for this date.`}</div>}
          {shown.map(g => (
            <section className="dp-zonecard" key={g.zone}>
              <header><b>{g.zone === UNASSIGNED ? "Unassigned" : g.zone === HOME_PICKUP ? "🏠 Home Pickup" : g.zone}</b><span>{g.count} {g.count === 1 ? "order" : "orders"} · {rupee(g.total)}</span></header>
              {g.entries.map((en, i) => (
                <article id={"order-" + en.orderId} className={"dp-order" + (payMap["UND:" + en.id] && !isDelivered(en) ? " undel" : "") + (isNew(en) ? " new" : "") + (isDelivered(en) ? " done" : "") + (fly === en.id ? " fly" : "")} key={en.id} onClick={() => isNew(en) && markSeen([en.orderId])}>
                  <div className="dp-onum">{i + 1}</div>
                  <div className="dp-obody">
                    <div>
                      {isNew(en) && <span className="dp-tag newtag">NEW</span>}<b>{en.name}</b> · <a className="dp-call" href={`tel:+91${en.mobile}`} aria-label={`Call ${en.name}`}><span aria-hidden="true">📞</span> {en.mobile}</a>
                      {en.alt && <> · Alt <a className="dp-call" href={`tel:+91${en.alt}`} aria-label={`Call ${en.name} alternate number`}><span aria-hidden="true">📞</span> {en.alt}</a></>}{" "}
                      {!rep && <span className={"dp-tag " + (en.source === "website" ? "web" : "man")}>{en.source === "website" ? "Website" : "Manual"}</span>}
                      {!rep && en.edited && <span className="dp-tag edited">Edited</span>}
                      <span className={"dp-tag pay " + (isPaidStatus(stat(en)) ? "paid" : "cod")}>{PAY_LABEL[stat(en)]}</span>{!en.payment && en.status && !payMap[en.id] ? <span className="dp-tag pay unknown" title="Status in the Orders sheet (payment not recognised)">{en.status}</span> : null}
                    </div>
                    <div className="dp-addr">
                      {en.street ? <b>{en.street}</b> : en.homePickup || en.zone === HOME_PICKUP ? <b>Home pickup</b> : <b className="dp-nostreet">Street not identified</b>}
                      {!rep && en.streetFrom === "assigned" && <small className="dp-assigned"> (set by hand)</small>} — {withLinks(en.address)}
                    </div>
                    {mapOf(en) && (
                      <a className="dp-map" href={mapOf(en)} target="_blank" rel="noreferrer" aria-label={`Open map to ${en.name}`}>
                        <img src={gmapsPin} alt="" width="23" height="34" />
                        <span><b>Google Maps</b><small>Tap to navigate</small></span>
                      </a>
                    )}
                    <ul>{en.items.map((it, k) => <li key={k}>{itemText(it)}{it.amount > 0 && <span> ({rupee(it.amount)})</span>}</li>)}</ul>
                    {en.notes && <div className="dp-note">📝 {en.notes}</div>}
                    {en.addOn && <div className="dp-addon">📝 {en.addOn}</div>}
                    <div className="dp-payrow">
                    {stat(en) !== PREPAID && (
                      <select className={"dp-paysel " + (isPaidStatus(stat(en)) ? "paid" : "pend") + (needSet(en) && !isDelivered(en) ? " need" : "")} value={payMap[en.id] || ""} onChange={e => onPayChange(en, e.target.value)} aria-label={`Payment status of ${en.name}`}>
                        {payOptions(en)}
                      </select>
                    )}
                    {!isDelivered(en) && <button type="button" className="dp-deliv" onClick={() => tryDeliver(en)} aria-label={`Mark ${en.name} as delivered`}>✓ Mark delivered</button>}
                    </div>
                    {!isDelivered(en) && (
                      <div className="dp-undrow">
                        {payMap["UND:" + en.id] && <div className="dp-undtag">❌ Not delivered: <b>{UND_REASONS[payMap["UND:" + en.id]]}</b></div>}
                        <div className="dp-undwrap">
                          <button type="button" className="dp-undbtn" aria-haspopup="listbox" aria-expanded={undOpen === en.id} onClick={() => setUndOpen(undOpen === en.id ? "" : en.id)}>✖ Not delivered <span aria-hidden="true">▾</span></button>
                          {undOpen === en.id && (
                            <ul className="dp-undmenu" role="listbox" aria-label={`Reason ${en.name} was not delivered`}>
                              {Object.keys(UND_REASONS).filter((k, i) => i === 0 || !(en.homePickup || en.zone === HOME_PICKUP)).map(k => <li key={k} role="option" aria-selected={payMap["UND:" + en.id] === k}><button type="button" onClick={() => setUndelivered(en, k)}>{UND_REASONS[k]}</button></li>)}
                              {payMap["UND:" + en.id] && <li role="option"><button type="button" className="clr" onClick={() => setUndelivered(en, "")}>↩ Clear the reason</button></li>}
                            </ul>
                          )}
                        </div>
                      </div>
                    )}
                    {needHint === en.id && needSet(en) && <div className="dp-needpay" role="alert">⚠ Choose the payment status first (Set Pay Status), then mark delivered.</div>}
                    {isDelivered(en) && <div className="dp-donetag">✔ Delivered</div>}
                    <div className="dp-ototal">{rupee(en.total)}{en.deliveryCharge > 0 && <small> (incl. {rupee(en.deliveryCharge)} delivery)</small>}</div>
                    {!rep && moveFor === en.id && (
                      <div className="dp-assign dp-move">
                        <label htmlFor={`dp-mv-${en.id}`}>Deliver on</label>
                        <select id={`dp-mv-${en.id}`} value={moveSel} onChange={e => setMoveSel(e.target.value)}>
                          {weekChoices(en.deliveryDate, date).map(d => <option key={d} value={d}>{longDate(d)}</option>)}
                        </select>
                        <button className="btn sm" onClick={() => reschedule(en, moveSel)} disabled={moveSel === en.deliveryDate}>Move</button>
                        {en.source === "website" && webOrders.some(o => o.orderId === en.orderId && o.moved) && <button className="btn ghost sm" onClick={() => reschedule(en, "")}>↺ Original date</button>}
                        <button className="btn ghost sm" onClick={() => setMoveFor("")}>Cancel</button>
                      </div>
                    )}
                    {assignFor === en.id && (
                      <div className="dp-assign">
                        <Combo id={`dp-assign-${en.id}`} value={aq} onChange={setAq} options={streetChoices(aq)} onPick={o => assign(en, o)} placeholder="Type the street, e.g. siva, thaika, zone 2" emptyText="No street found" />
                        <button className="btn ghost sm" onClick={() => { setAssignFor(""); setAq(""); }}>Cancel</button>
                      </div>
                    )}
                  </div>
                  <div className="dp-oact">
                    {isDelivered(en) ? (
                      <>
                        <button className="btn ghost sm" onClick={() => setDelivered(en, false)} aria-label={`Undo delivered for ${en.name}`}>↩ Undo</button>
                        {(isPaidStatus(stat(en)) ? canThank(en) : canRequestPay(en)) && <button className="btn sm" onClick={() => askPay(en)} aria-label={`Send WhatsApp message to ${en.name}`}>{isPaidStatus(stat(en)) ? "💬 Thanks" : "💬 Pay link"}</button>}
                      </>
                    ) : rep ? null : en.source === "website" ? (
                      <>
                        <button className="btn ghost sm" onClick={() => edit(en)} aria-label={`Edit ${en.name}`}>✎ Edit</button>
                        <button className="btn ghost sm" onClick={() => { setMoveFor(moveFor === en.id ? "" : en.id); setMoveSel(en.deliveryDate || date); }} aria-label={`Change delivery week for ${en.name}`}>📅</button>
                        <button className={"btn sm" + (en.streetFrom === "none" && !en.homePickup ? "" : " ghost")} onClick={() => { setAssignFor(assignFor === en.id ? "" : en.id); setAq(""); }} aria-label={`Set street for ${en.name}`}>📍 Street</button>
                        {en.streetFrom === "assigned" && !en.edited && <button className="btn ghost sm" onClick={() => assign(en, null)} aria-label={`Use automatic street for ${en.name}`}>↺ Auto</button>}
                        {en.edited && <button className="btn ghost sm" onClick={() => resetEdit(en)} aria-label={`Restore the original order of ${en.name}`}>↺ Original</button>}
                        <button className="btn danger sm" onClick={() => deleteWeb(en)} aria-label={`Delete website order of ${en.name}`}>🗑</button>
                      </>
                    ) : (
                      <>
                        <button className="btn ghost sm" onClick={() => edit(en)} aria-label={`Edit ${en.name}`}>✎ Edit</button>
                        <button className="btn ghost sm" onClick={() => { setMoveFor(moveFor === en.id ? "" : en.id); setMoveSel(en.deliveryDate || date); }} aria-label={`Change delivery week for ${en.name}`}>📅</button>
                        <button className="btn danger sm" onClick={() => remove(en)} aria-label={`Delete ${en.name}`}>🗑</button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </section>
          ))}
        </>
      )}
    </div>
  );
}
