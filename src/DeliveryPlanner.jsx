import { useState, useEffect, useCallback, useMemo } from "react";
import { adminCall } from "./analytics.js";
import { getAdminKey, setAdminKey } from "./adminSession.js";
import { LINES, fmtQty, DELIVERY_CHARGE, FREE_DELIVERY_FROM } from "./App.jsx"; // same products and prices as the website
import { ZONES, OTHER_STREET, UNASSIGNED, zoneOfStreet } from "./zones.js";
import { buildItems, sumItems, incQty, decQty, chargeSuggested, validateEntry, groupByZone, nextSundayISO, longDate } from "./deliveryLogic.js";
import "./delivery.css";

const rupee = n => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const EMPTY = { name: "", mobile: "", address: "", street: "", streetOther: "" };
const ERRORS = {
  unauthorized: "Wrong admin key.",
  not_configured: "Admin key is not set. Add ANALYTICS_ADMIN_KEY in Apps Script > Project Settings > Script properties.",
  too_many_attempts: "Too many wrong attempts. Please wait 10 minutes and try again.",
  no_endpoint: "VITE_ORDER_ENDPOINT is not configured for this build.",
  not_found: "That order no longer exists.",
};

export default function DeliveryPlanner() {
  const [key, setKeyState] = useState(getAdminKey());
  const setKey = k => { setAdminKey(k); setKeyState(k); };
  const [input, setInput] = useState("");
  const [date, setDate] = useState(nextSundayISO());
  const [entries, setEntries] = useState([]);
  const [dates, setDates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [f, setF] = useState(EMPTY);
  const [qty, setQty] = useState({});
  const [charge, setCharge] = useState("no");
  const [touched, setTouched] = useState(false);
  const [editId, setEditId] = useState("");
  const [errs, setErrs] = useState({});
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const items = useMemo(() => buildItems(LINES, qty, fmtQty), [qty]);
  const subtotal = sumItems(items);
  // Suggested from the website rule until the admin picks Yes / No manually (no extra render, so no flicker)
  const chargeOn = touched ? charge : (chargeSuggested(subtotal, FREE_DELIVERY_FROM) ? "yes" : "no");
  const deliveryCharge = chargeOn === "yes" ? DELIVERY_CHARGE : 0;
  const total = subtotal + deliveryCharge;
  const groups = useMemo(() => groupByZone(entries), [entries]);
  const clearErr = k => { if (errs[k]) setErrs({ ...errs, [k]: undefined }); }; // a message disappears as soon as the field is corrected
  const up = k => e => { setF({ ...f, [k]: e.target.value }); clearErr(k); };

  const fail = r => {
    const code = r && r.error;
    if (code === "unauthorized" || code === "not_configured" || code === "too_many_attempts") { setKey(""); setEntries([]); }
    setError(ERRORS[code] || (r && r.error) || "Something went wrong. Please try again.");
  };

  const load = useCallback(async (k, d) => {
    setLoading(true); setError("");
    try {
      const r = await adminCall("delivery-list", k, { date: d });
      if (r && r.success) { setEntries(r.entries); setDates(r.dates); } else fail(r);
    } catch (e) { setError("Could not reach the server. Check your connection and try again."); }
    setLoading(false);
  }, []);

  useEffect(() => { if (key) load(key, date); }, [key, date, load]);
  useEffect(() => { const t = document.title; document.title = "Delivery Planner"; return () => { document.title = t; }; }, []);

  const submitKey = e => { e.preventDefault(); const k = input.trim(); if (k) { setInput(""); setKey(k); } };

  const resetForm = () => { setF(EMPTY); setQty({}); setTouched(false); setEditId(""); setErrs({}); };

  const street = f.street === OTHER_STREET && f.streetOther.trim() ? `Other – ${f.streetOther.trim()}` : f.street;
  async function save() {
    const e = validateEntry({ ...f, street: f.street }, items);
    setErrs(e);
    if (Object.keys(e).length) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const entry = {
        id: editId || undefined, deliveryDate: date, zone: f.street === OTHER_STREET ? UNASSIGNED : zoneOfStreet(f.street), street,
        name: f.name.trim(), mobile: f.mobile.trim(), address: f.address.trim(), items, deliveryCharge,
      };
      const r = await adminCall("delivery-save", key, { entry });
      if (!r.success) fail(r);
      else { setNotice(editId ? "Order updated." : "Order added."); resetForm(); await load(key, date); }
    } catch (err) { setError("Could not save. Check your connection and try again."); }
    setSaving(false);
  }

  function edit(en) {
    const known = ZONES.some(z => z.streets.includes(en.street));
    setF({ name: en.name, mobile: en.mobile, address: en.address, street: known ? en.street : OTHER_STREET, streetOther: known ? "" : en.street.replace(/^Other – /, "").replace(OTHER_STREET, "") });
    const q = {}; en.items.forEach(i => { q[i.id] = i.quantity; });
    setQty(q); setCharge(en.deliveryCharge > 0 ? "yes" : "no"); setTouched(true); setEditId(en.id); setErrs({}); setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function remove(en) {
    if (!window.confirm(`Delete the order of ${en.name}?`)) return;
    setError(""); setNotice("");
    try {
      const r = await adminCall("delivery-delete", key, { id: en.id });
      if (!r.success) fail(r); else { setNotice("Order deleted."); if (editId === en.id) resetForm(); await load(key, date); }
    } catch (e) { setError("Could not delete. Please try again."); }
  }

  async function downloadDoc() {
    if (!entries.length) { setError("There are no orders for this date to export."); return; }
    setExporting(true); setError("");
    try {
      const { deliveryDocBlob } = await import("./deliveryDoc.js"); // loaded only now
      const blob = await deliveryDocBlob({ entries, date });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `kayal-delivery-plan-${date}.docx`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) { setError("Could not create the Word document."); }
    setExporting(false);
  }

  const lineHint = l => (l.kind === "kg" ? `₹${l.price}/kg${l.q250 ? ` · 250 gm ₹${l.q250}` : ""}${l.min ? ` · min ${l.min} kg` : ""}` : `₹${l.price} each`);

  return (
    <div className="dp">
      <div className="dp-head">
        <h1>🚚 Delivery Planner</h1>
        <span className="dp-links"><a href="#admin">📊 Analytics</a><a href="#">← Shop</a></span>
      </div>

      {!key && (
        <form className="dp-card dp-login" onSubmit={submitKey}>
          <label htmlFor="dp-key">Admin key</label>
          <input id="dp-key" type="password" value={input} onChange={e => setInput(e.target.value)} autoComplete="off" autoFocus />
          <button className="btn" type="submit">Open planner</button>
          <small>Same key as the analytics page. It is kept in memory only and must be entered again after a refresh.</small>
        </form>
      )}

      {error && <div className="dp-error" role="alert">{error}</div>}
      {notice && <div className="dp-ok" role="status">{notice}</div>}

      {key && (
        <>
          <div className="dp-card dp-date">
            <label htmlFor="dp-date">Delivery date</label>
            <input id="dp-date" type="date" value={date} onChange={e => e.target.value && setDate(e.target.value)} />
            <b>{longDate(date)}</b>
            {dates.length > 0 && (
              <div className="dp-chips">
                {dates.map(d => <button key={d.date} className={"dp-chip" + (d.date === date ? " on" : "")} onClick={() => setDate(d.date)}>{d.date.slice(5)} ({d.count})</button>)}
              </div>
            )}
          </div>

          <h2 className="dp-h">{editId ? "Edit order" : "New order"}</h2>
          <div className="dp-card dp-form">
            <label htmlFor="dp-name">Customer name *</label>
            <input id="dp-name" value={f.name} onChange={up("name")} autoComplete="off" />
            {errs.name && <div className="dp-err">{errs.name}</div>}

            <label htmlFor="dp-mobile">Mobile *</label>
            <input id="dp-mobile" value={f.mobile} onChange={e => { setF({ ...f, mobile: e.target.value.replace(/\D/g, "").slice(0, 10) }); clearErr("mobile"); }} inputMode="numeric" autoComplete="off" />
            {errs.mobile && <div className="dp-err">{errs.mobile}</div>}

            <label htmlFor="dp-address">Address *</label>
            <textarea id="dp-address" rows={2} value={f.address} onChange={up("address")} placeholder="House / door no., landmark" />
            {errs.address && <div className="dp-err">{errs.address}</div>}

            <label htmlFor="dp-street">Street (zone) *</label>
            <select id="dp-street" value={f.street} onChange={e => { setF({ ...f, street: e.target.value }); clearErr("street"); }}>
              <option value="">Select street…</option>
              {ZONES.map(z => (
                <optgroup key={z.id} label={z.id}>{z.streets.map(s => <option key={s} value={s}>{s}</option>)}</optgroup>
              ))}
              <optgroup label="Not in the list"><option value={OTHER_STREET}>{OTHER_STREET}</option></optgroup>
            </select>
            {f.street && <small className="dp-zone">Zone: <b>{f.street === OTHER_STREET ? UNASSIGNED : zoneOfStreet(f.street)}</b></small>}
            {f.street === OTHER_STREET && <input value={f.streetOther} onChange={up("streetOther")} placeholder="Street / area name (optional)" aria-label="Street or area name" />}
            {errs.street && <div className="dp-err">{errs.street}</div>}

            <label>Items *</label>
            <div className="dp-items">
              {LINES.map(l => {
                const q = qty[l.id] || 0;
                return (
                  <div className={"dp-item" + (q ? " on" : "")} key={l.id}>
                    <div className="dp-iname"><b>{l.name}</b><small>{lineHint(l)}</small></div>
                    <div className="dp-qty">
                      <button type="button" aria-label={`Decrease ${l.name}`} onClick={() => { setQty({ ...qty, [l.id]: decQty(l, q) }); clearErr("items"); }}>−</button>
                      <span>{q ? fmtQty(l, q) : "0"}</span>
                      <button type="button" aria-label={`Increase ${l.name}`} onClick={() => { setQty({ ...qty, [l.id]: incQty(l, q) }); clearErr("items"); }}>+</button>
                    </div>
                  </div>
                );
              })}
            </div>
            {errs.items && <div className="dp-err">{errs.items}</div>}

            <fieldset className="dp-charge">
              <legend>Delivery charge applicable?</legend>
              <label className={"dp-radio" + (chargeOn === "yes" ? " on" : "")}>
                <input type="radio" name="dp-charge" checked={chargeOn === "yes"} onChange={() => { setCharge("yes"); setTouched(true); }} /> Yes (+{rupee(DELIVERY_CHARGE)})
              </label>
              <label className={"dp-radio" + (chargeOn === "no" ? " on" : "")}>
                <input type="radio" name="dp-charge" checked={chargeOn === "no"} onChange={() => { setCharge("no"); setTouched(true); }} /> No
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
              {(editId || subtotal > 0 || f.name) && <button className="btn ghost" type="button" disabled={saving} onClick={resetForm}>{editId ? "Cancel edit" : "Clear form"}</button>}
            </div>
          </div>

          <div className="dp-listhead">
            <h2 className="dp-h">Orders by zone <small>({entries.length} · {rupee(groups.reduce((s, g) => s + g.total, 0))})</small></h2>
            <span>
              <button className="btn ghost sm" onClick={() => load(key, date)} disabled={loading}>{loading ? "Loading…" : "↻ Refresh"}</button>{" "}
              <button className="btn sm" onClick={downloadDoc} disabled={exporting || !entries.length}>{exporting ? "Preparing…" : "⬇ Download Word (.docx)"}</button>{" "}
              <button className="btn ghost sm" onClick={() => { setKey(""); setEntries([]); setNotice(""); resetForm(); }}>Sign out</button>
            </span>
          </div>

          {!groups.length && !loading && <div className="dp-card">No orders for this date yet.</div>}
          {groups.map(g => (
            <section className="dp-zonecard" key={g.zone}>
              <header><b>{g.zone === UNASSIGNED ? "Unassigned" : g.zone}</b><span>{g.count} {g.count === 1 ? "order" : "orders"} · {rupee(g.total)}</span></header>
              {g.entries.map((en, i) => (
                <article className="dp-order" key={en.id}>
                  <div className="dp-onum">{i + 1}</div>
                  <div className="dp-obody">
                    <div><b>{en.name}</b> · <a href={`tel:+91${en.mobile}`}>{en.mobile}</a></div>
                    <div className="dp-addr"><b>{en.street}</b> — {en.address}</div>
                    <ul>{en.items.map((it, k) => <li key={k}>{it.name} – {it.qtyText} <span>({rupee(it.amount)})</span></li>)}</ul>
                    <div className="dp-ototal">{rupee(en.total)}{en.deliveryCharge > 0 && <small> (incl. {rupee(en.deliveryCharge)} delivery)</small>}</div>
                  </div>
                  <div className="dp-oact">
                    <button className="btn ghost sm" onClick={() => edit(en)} aria-label={`Edit ${en.name}`}>✎ Edit</button>
                    <button className="btn danger sm" onClick={() => remove(en)} aria-label={`Delete ${en.name}`}>🗑</button>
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
