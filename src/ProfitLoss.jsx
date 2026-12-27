import { useState, useEffect } from "react";

// Profit / loss of one delivery date (admin, Cash flow tab):
//   sales (all orders of the date, delivery charges included)
//   − the supplier bill saved in Item totals
//   − the expenses typed in here (delivery person's salary, packing charge, petrol, other)
// The supplier total is read from the saved bill of the same date; the expenses are saved per date.
const num = v => { const n = Number(String(v).replace(/,/g, "")); return Number.isFinite(n) && n > 0 ? n : 0; };
const r2 = n => Math.round(n * 100) / 100;
const FIELDS = [["salary", "🛵 Delivery person's salary"], ["packing", "📦 Packing charge"], ["petrol", "⛽ Petrol"], ["other", "➕ Other"]];

export default function ProfitLoss({ date, sales, collected, call, rupee }) {
  const [cost, setCost] = useState(undefined);   // supplier bill: undefined = loading, null = none saved, number = saved total
  const [failed, setFailed] = useState(false);
  const [ex, setEx] = useState({ salary: "", packing: "", petrol: "", other: "", otherNote: "" });
  const [exSaved, setExSaved] = useState(false);  // true when these figures are what is stored for the date
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [open, setOpen] = useState(false);       // the expenses form is hidden until "Show" is tapped

  useEffect(() => {
    let live = true;
    setCost(undefined); setFailed(false); setEx({ salary: "", packing: "", petrol: "", other: "", otherNote: "" }); setExSaved(false); setDirty(false); setMsg("");
    call("delivery-supplier-get", { date }).then(r => {
      if (!live) return;
      if (r && r.success) setCost(r.saved ? Number(r.total) || 0 : null); else setFailed(true);
    }).catch(() => { if (live) setFailed(true); });
    call("delivery-expense-get", { date }).then(r => {
      if (!live || !r || !r.success || !r.saved) return;
      const f = n => (r[n] ? String(r[n]) : "");
      setEx({ salary: f("salary"), packing: f("packing"), petrol: f("petrol"), other: f("other"), otherNote: r.otherNote || "" }); setExSaved(true);
    }).catch(() => {});
    return () => { live = false; };
  }, [date]);   // eslint-disable-line react-hooks/exhaustive-deps

  const expenses = r2(num(ex.salary) + num(ex.packing) + num(ex.petrol) + num(ex.other));
  const have = typeof cost === "number";
  const gross = have ? r2(sales - cost) : 0;
  const net = have ? r2(gross - expenses) : 0;
  const pct = have && sales > 0 ? Math.round((Math.abs(net) / sales) * 1000) / 10 : null;
  const cash = have ? r2(collected - cost - expenses) : 0;
  const signed = n => `${n < 0 ? "− " : ""}${rupee(Math.abs(n))}`;

  const set = (k, v) => { setEx(e => ({ ...e, [k]: v })); setDirty(true); setMsg(""); };
  async function save() {
    if (busy) return;
    setBusy(true); setMsg("");
    try {
      const r = await call("delivery-expense-save", { date, salary: num(ex.salary), packing: num(ex.packing), petrol: num(ex.petrol), other: num(ex.other), otherNote: ex.otherNote });
      if (r && r.success) { setDirty(false); setExSaved(true); setMsg("Expenses saved."); } else setMsg((r && r.error) || "Could not save. Try again.");
    } catch (e) { setMsg("Could not save. Check the connection and try again."); }
    setBusy(false);
  }

  return (
    <div className={"dp-pl" + (have ? (net >= 0 ? " win" : " loss") : "")} aria-label="Profit or loss">
      <h4>📈 Profit / Loss</h4>
      <div className="dp-pl-rows">
        <div><span>Sales (all orders)</span><b>{rupee(sales)}</b></div>
        <div><span>Supplier bill</span><b>{cost === undefined ? "…" : have ? `− ${rupee(cost)}` : "—"}</b></div>
        {have && <div className="dp-pl-sub"><span>Gross {gross >= 0 ? "profit" : "loss"}</span><b>{signed(gross)}</b></div>}
      </div>

      <div className="dp-exp-head">
        <span>Expenses <b>{rupee(expenses)}</b>{dirty ? " (unsaved)" : ""}</span>
        <button type="button" className="dp-linkbtn2" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls="dp-exp-form">{open ? "Hide ▴" : expenses > 0 ? "Show / edit ▾" : "Add expenses ▾"}</button>
      </div>
      {open && (
      <div className="dp-exp" id="dp-exp-form">
        <h5>Expenses (type in by hand)</h5>
        {FIELDS.map(([k, label]) => (
          <div className="dp-exp-row" key={k}>
            <label htmlFor={`dp-ex-${k}`}>{label}</label>
            <span className="dp-exp-in"><i>₹</i><input id={`dp-ex-${k}`} inputMode="decimal" value={ex[k]} placeholder="0" onChange={e => set(k, e.target.value.replace(/[^\d.]/g, ""))} /></span>
          </div>
        ))}
        {num(ex.other) > 0 && (
          <div className="dp-exp-row">
            <label htmlFor="dp-ex-note">What is “Other”?</label>
            <input id="dp-ex-note" className="dp-exp-note" maxLength={60} value={ex.otherNote} placeholder="e.g. gas, ice" onChange={e => set("otherNote", e.target.value)} />
          </div>
        )}
        <div className="dp-exp-tot"><span>Total expenses</span><b>{rupee(expenses)}</b></div>
        <div className="dp-exp-act">
          <button type="button" className="btn sm" onClick={save} disabled={busy || (!dirty && exSaved)}>{busy ? "Saving…" : exSaved && !dirty ? "✓ Saved" : "💾 Save expenses"}</button>
          {msg && <span className="dp-hint" role="status">{msg}</span>}
        </div>
      </div>
      )}

      <div className="dp-pl-rows">
        <div className="dp-pl-res">
          <span>{!have ? "Net profit / loss" : net >= 0 ? "Net profit" : "Net loss"}{pct !== null ? ` (${pct}%)` : ""}</span>
          <b>{have ? signed(net) : "—"}</b>
        </div>
      </div>
      {have && <p className="dp-hint">Cash in hand after paying the supplier and the expenses (collected {rupee(collected)} − bill − expenses): <b className={cash < 0 ? "neg" : ""}>{signed(cash)}</b></p>}
      {cost === null && <p className="dp-hint">No supplier bill saved for this date yet. Enter and save it in <b>📦 Item totals</b> and the profit appears here.</p>}
      {failed && <p className="dp-hint">Could not read the supplier bill. Refresh and try again.</p>}
      {exSaved && dirty && <p className="dp-hint">Unsaved changes: the figures above use what you typed, but they are only kept after you tap Save.</p>}
      <p className="dp-hint">Sales include delivery charges.</p>
    </div>
  );
}
