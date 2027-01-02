import { useState, useEffect, useMemo } from "react";

// Supplier bill (admin, Item totals tab): what the supplier actually delivered and the price agreed, saved per delivery date.
// Beef + boneless + minced are billed as ONE item; liver + manga (combo pack) + spleen are weighed together as ONE item; everything else item by item.
// Lines in kg that carry the same rate are also shown as one rate line ("11 kg × ₹350"), like the supplier writes it.
// Starting prices: the prices of the last saved bill, else the list below (editable on every bill).
const MEAT_KEYS = ["beef", "thanikari", "kottu"];
const SPLEEN_KG = { "spleen-s": 0.07, "spleen-l": 0.175 };   // a spleen is ordered by the piece but billed by weight: estimate, editable
const OFFAL_KEYS = ["liver", "combo", "spleen-s", "spleen-l"];
const PRICE = { meat: 350, offal: 350, liver: 400, "brain-s": 50, "brain-l": 50, "tail-s": 100, "tail-l": 200, kudal: 50, "spleen-s": 350, "spleen-l": 350, combo: 350 };
const rupee = n => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const r2 = n => Math.round(n * 100) / 100;
const num = v => { const n = parseFloat(String(v).replace(/,/g, "")); return Number.isFinite(n) && n >= 0 ? n : 0; };
const trim = n => String(+Number(n).toFixed(3));

// rows = itemTotals(...) before grouping: [{key, name, kind, quantity}]
function buildRows(rows) {
  const out = [];
  rows = rows.filter(r => !String(r.key).startsWith("pickle"));   // homemade pickle is not bought from the supplier
  const meat = rows.filter(r => MEAT_KEYS.includes(r.key));
  if (meat.length) {
    const q = +meat.reduce((s, r) => s + r.quantity, 0).toFixed(3);
    out.push({ key: "meat", name: "மொத்த கறி – beef + boneless + minced", unit: "kg", ordered: q, hint: `${trim(q)} kg`, price: PRICE.meat });
  }
  const off = rows.filter(r => OFFAL_KEYS.includes(r.key));
  if (off.length) {
    const parts = off.map(r => SPLEEN_KG[r.key] ? { r, kg: +(r.quantity * SPLEEN_KG[r.key]).toFixed(3), txt: `${trim(r.quantity)} pcs spleen` } : { r, kg: r.quantity, txt: `${trim(r.quantity)} kg ${r.key === "liver" ? "liver" : "combo pack"}` });
    const kg = +parts.reduce((t, x) => t + x.kg, 0).toFixed(3);
    out.push({ key: "offal", name: "ஈரல் + மாங்கா + மண்ணீரல் – liver + manga + spleen", unit: "kg", ordered: kg, hint: `${parts.map(x => x.txt).join(" + ")} (≈ ${trim(kg)} kg)`, price: PRICE.offal });
  }
  rows.filter(r => !MEAT_KEYS.includes(r.key) && !OFFAL_KEYS.includes(r.key)).forEach(r => {
    {
      const unit = r.kind === "kg" ? "kg" : "pc";
      out.push({ key: r.key, name: r.name, unit, ordered: r.quantity, hint: `${trim(r.quantity)} ${unit === "kg" ? "kg" : "pcs"}`, price: PRICE[r.key] || 0 });
    }
  });
  return out;
}

export default function SupplierBill({ date, longDate, totals, call, copyText, onNotice, onError, onSplit }) {
  const base = useMemo(() => buildRows(totals), [totals]);
  const [vals, setVals] = useState({});          // key -> { qty, price } as typed (strings)
  const [custom, setCustom] = useState([]);      // extra items: { key, name, unit, qty, price }
  const [gone, setGone] = useState([]);          // saved rows whose order is no longer in the list
  const [last, setLast] = useState({});         // prices of the last saved bill: key -> price
  const [saved, setSaved] = useState(null);      // { savedAt } of the last saved bill
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [split, setSplit] = useState({ leg: "", neck: "" });   // of the meat bought: leg meat kg + neck meat kg (optional)
  useEffect(() => { if (onSplit) onSplit({ leg: num(split.leg), neck: num(split.neck) }); }, [split.leg, split.neck]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (onSplit) onSplit({ leg: 0, neck: 0 }); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  // load the saved bill of this date
  useEffect(() => {
    let live = true;
    setVals({}); setCustom([]); setGone([]); setSaved(null); setDirty(false); setSplit({ leg: "", neck: "" });
    call("delivery-supplier-get", { date }).then(r => {
      if (live && r && r.success && r.lastPrices) setLast(r.lastPrices);
      if (!live || !r || !r.success || !r.saved) return;
      const v = {}, c = [], g = [];
      (r.rows || []).forEach(x => {
        if (x.custom) c.push({ key: x.key, name: x.name, unit: x.unit, qty: trim(x.qty), price: trim(x.price) });
        else { v[x.key] = { qty: trim(x.qty), price: trim(x.price) }; g.push(x); if (x.key === "meat") setSplit({ leg: x.leg > 0 ? trim(x.leg) : "", neck: x.neck > 0 ? trim(x.neck) : "" }); }
      });
      setVals(v); setCustom(c); setGone(g); setSaved({ savedAt: r.savedAt });
    }).catch(() => {});
    return () => { live = false; };
  }, [date]);   // eslint-disable-line react-hooks/exhaustive-deps

  // saved rows that are not in today's orders any more stay on the bill (with the ordered quantity saved with them)
  const shownBase = useMemo(() => {
    const have = new Set(base.map(b => b.key));
    return [...base, ...gone.filter(g => !have.has(g.key)).map(g => ({ key: g.key, name: g.name, unit: g.unit, ordered: g.ordered, hint: `${trim(g.ordered)} ${g.unit} (not in the orders now)`, price: g.price }))];
  }, [base, gone]);

  const lines = [
    ...shownBase.map(b => { const v = vals[b.key] || {}; return { key: b.key, name: b.name, unit: b.unit, ordered: b.ordered, hint: b.hint, qty: v.qty !== undefined ? v.qty : trim(b.ordered), price: v.price !== undefined ? v.price : String(last[b.key] !== undefined ? last[b.key] : (b.price || "")) }; }),
    ...custom.map(c => ({ ...c, ordered: 0, hint: "added by you", custom: true })),
  ];
  const amount = l => r2(num(l.qty) * num(l.price));
  const total = r2(lines.reduce((s, l) => s + amount(l), 0));
  // kg lines with the same rate, written as one rate line (needs 2 or more lines)
  const rateGroups = (() => {
    const g = new Map();
    lines.filter(l => l.unit === "kg" && num(l.qty) > 0 && num(l.price) > 0).forEach(l => { const k = num(l.price); (g.get(k) || g.set(k, []).get(k)).push(l); });
    return [...g.entries()].filter(([, ls]) => ls.length > 1).map(([price, ls]) => { const kg = r2(ls.reduce((t, l) => t + num(l.qty), 0)); return { price, ls, kg, amt: r2(kg * price) }; });
  })();
  const inGroup = new Set(rateGroups.flatMap(g => g.ls.map(l => l.key)));

  const setVal = (key, field, value) => { const cur = lines.find(l => l.key === key); setVals(m => ({ ...m, [key]: { qty: cur.qty, price: cur.price, ...m[key], [field]: value } })); setDirty(true); };
  const setCust = (key, field, value) => { setCustom(a => a.map(c => c.key === key ? { ...c, [field]: value } : c)); setDirty(true); };
  const addCustom = () => { setCustom(a => [...a, { key: "x" + Date.now(), name: "", unit: "kg", qty: "", price: "" }]); setDirty(true); };
  const refill = () => { setVals({}); setDirty(true); };

  const payloadRows = () => lines.filter(l => l.custom ? l.name.trim() || num(l.qty) : true).map(l => ({ key: l.key, name: l.name.trim() || "Other item", unit: l.unit, ordered: l.ordered, qty: num(l.qty), price: num(l.price), custom: !!l.custom, ...(l.key === "meat" ? { leg: num(split.leg), neck: num(split.neck) } : {}) }));
  async function save() {
    if (busy) return;
    setBusy(true); onError("");
    try {
      const r = await call("delivery-supplier-save", { date, rows: payloadRows() });
      if (r && r.success) { setSaved({ savedAt: r.savedAt }); setDirty(false); onNotice(`Supplier bill saved · ${rupee(r.total)}`); }
      else onError("Could not save the supplier bill. Please try again.");
    } catch (e) { onError("Could not save the supplier bill. Please try again."); }
    setBusy(false);
  }
  const kgT = n => `${trim(num(n))} kg`;
  const legNeckText = () => [num(split.leg) > 0 && `    • Leg meat – ${kgT(split.leg)}`, num(split.neck) > 0 && `    • Neck meat – ${kgT(split.neck)}`].filter(Boolean);
  const billText = () => {
    const out = [`Kayal Fresh Meat – supplier bill for ${longDate(date)}`, ""];
    const done = new Set();
    let no = 0;
    lines.filter(l => num(l.qty) > 0).forEach(l => {
      if (done.has(l.key)) return;
      const g = rateGroups.find(x => x.ls.includes(l));
      if (g) {
        g.ls.forEach(x => { out.push(`${++no}. ${x.name.split(" – ")[0]} – ${kgT(x.qty)}`); if (x.key === "meat") legNeckText().forEach(t => out.push(t)); done.add(x.key); });
        out.push(`    Rate (${trim(g.kg)} × ${trim(g.price)}) – ${rupee(g.amt)}`);
      } else if (l.unit === "kg") { out.push(`${++no}. ${l.name.split(" – ")[0]} – ${kgT(l.qty)} × ${rupee(num(l.price))} = ${rupee(amount(l))}`); if (l.key === "meat") legNeckText().forEach(t => out.push(t)); }
      else out.push(`${++no}. ${l.name.split(" – ")[0]} (${trim(num(l.qty))}) – ${rupee(amount(l))} (per piece ${rupee(num(l.price))})`);
      done.add(l.key);
    });
    out.push("", `Total: ${rupee(total)}`);
    return out.join("\n");
  };

  return (
    <section className="dp-card dp-supplier" aria-label="Supplier bill">
      <h3>🧾 Supplier bill · {longDate(date)}</h3>
      <p className="dp-hint">Type what the supplier really delivered and the price per kg / piece. Quantities start from the orders and prices from your last saved bill; change them when the supply or the rate differs. Meat and liver + manga + spleen are weighed together, so type the weight you really got.</p>
      {lines.length === 0 && <p className="dp-hint">No items ordered for this date. Use “Add item” if you still bought something.</p>}
      <div className="dp-sup-list">
        {lines.map((l, n) => (
          <div className="dp-sup-row" key={l.key}>
            {l.custom
              ? <div className="dp-sup-namerow"><span className="dp-sup-no">{n + 1}.</span><input className="dp-sup-name" aria-label="Item name" placeholder="Item name" value={l.name} onChange={e => setCust(l.key, "name", e.target.value)} /></div>
              : <div className="dp-sup-title"><b><span className="dp-sup-no">{n + 1}.</span> {l.name}</b><small>Ordered: {l.hint}</small></div>}
            <div className="dp-sup-grid">
              <label>Received ({l.unit === "kg" ? "kg" : "pcs"})
                <input inputMode="decimal" value={l.qty} onChange={e => l.custom ? setCust(l.key, "qty", e.target.value) : setVal(l.key, "qty", e.target.value)} />
              </label>
              <label>₹ per {l.unit === "kg" ? "kg" : "piece"}
                <input inputMode="decimal" value={l.price} onChange={e => l.custom ? setCust(l.key, "price", e.target.value) : setVal(l.key, "price", e.target.value)} />
              </label>
              <div className="dp-sup-amt"><span>Amount</span><b>{rupee(amount(l))}</b></div>
            </div>
            {l.key === "meat" && (
              <div className="dp-sup-grid dp-sup-split">
                <label>↳ Leg meat (kg)
                  <input inputMode="decimal" placeholder="optional" value={split.leg} onChange={e => { setSplit(s => ({ ...s, leg: e.target.value })); setDirty(true); }} />
                </label>
                <label>↳ Neck meat (kg)
                  <input inputMode="decimal" placeholder="optional" value={split.neck} onChange={e => { setSplit(s => ({ ...s, neck: e.target.value })); setDirty(true); }} />
                </label>
                <div className="dp-sup-amt"><span>Rest</span><b>{trim(Math.max(0, num(l.qty) - num(split.leg) - num(split.neck)))} kg</b></div>
              </div>
            )}
            {l.custom && (
              <div className="dp-sup-cx">
                <select aria-label="Unit" value={l.unit} onChange={e => setCust(l.key, "unit", e.target.value)}><option value="kg">per kg</option><option value="pc">per piece</option></select>
                <button type="button" className="btn ghost sm" onClick={() => { setCustom(a => a.filter(c => c.key !== l.key)); setDirty(true); }}>Remove</button>
              </div>
            )}
          </div>
        ))}
      </div>
      {rateGroups.map(g => (
        <div className="dp-sup-rate" key={g.price}>
          <span>{g.ls.map(l => l.name.split(" – ")[0]).join(" + ")}</span>
          <b>{trim(g.kg)} kg × {rupee(g.price)} = {rupee(g.amt)}</b>
        </div>
      ))}
      <div className="dp-sup-total"><span>Total to pay the supplier</span><b>{rupee(total)}</b></div>
      <div className="dp-totals-actions">
        <button className="btn sm" onClick={save} disabled={busy}>{busy ? "Saving…" : "💾 Save bill"}</button>{" "}
        <button className="btn ghost sm" onClick={addCustom}>＋ Add item</button>{" "}
        <button className="btn ghost sm" onClick={refill}>↺ Refill from orders</button>
      </div>
      <p className="dp-hint">{dirty ? "Not saved yet." : saved ? `Saved ✓ ${saved.savedAt}` : "Nothing saved for this date yet."}</p>
      <div className="dp-totals-actions">
        <button className="btn ghost sm" onClick={async () => onNotice((await copyText(billText())) ? "Supplier bill copied." : "Could not copy. Select the text and copy it by hand.")}>📋 Copy bill</button>{" "}
        <a className="btn ghost sm" href={`https://wa.me/?text=${encodeURIComponent(billText())}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
      </div>
    </section>
  );
}
