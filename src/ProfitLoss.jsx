import { useState, useEffect } from "react";

// Profit / loss of one delivery date (admin, Cash flow tab):
//   sales (all orders of the date, delivery charges included)  minus  the supplier bill saved in Item totals.
// Nothing is stored here; the supplier total is read from the saved bill of the same date.
export default function ProfitLoss({ date, sales, collected, call, rupee }) {
  const [cost, setCost] = useState(undefined);   // undefined = loading, null = no saved bill, number = saved total
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setCost(undefined); setFailed(false);
    call("delivery-supplier-get", { date }).then(r => {
      if (!live) return;
      if (r && r.success) setCost(r.saved ? Number(r.total) || 0 : null); else setFailed(true);
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [date]);   // eslint-disable-line react-hooks/exhaustive-deps

  const have = typeof cost === "number";
  const profit = have ? Math.round((sales - cost) * 100) / 100 : 0;
  const pct = have && sales > 0 ? Math.round((Math.abs(profit) / sales) * 1000) / 10 : null;
  const cash = have ? Math.round((collected - cost) * 100) / 100 : 0;

  return (
    <div className={"dp-pl" + (have ? (profit >= 0 ? " win" : " loss") : "")} aria-label="Profit or loss">
      <h4>📈 Profit / Loss</h4>
      <div className="dp-pl-rows">
        <div><span>Sales (all orders)</span><b>{rupee(sales)}</b></div>
        <div><span>Supplier bill</span><b>{cost === undefined ? "…" : have ? `− ${rupee(cost)}` : "—"}</b></div>
        <div className="dp-pl-res">
          <span>{!have ? "Profit / Loss" : profit >= 0 ? "Profit" : "Loss"}{pct !== null ? ` (${pct}%)` : ""}</span>
          <b>{have ? `${profit < 0 ? "− " : ""}${rupee(Math.abs(profit))}` : "—"}</b>
        </div>
      </div>
      {have && <p className="dp-hint">Cash in hand after paying the supplier (collected {rupee(collected)} − bill): <b className={cash < 0 ? "neg" : ""}>{cash < 0 ? "− " : ""}{rupee(Math.abs(cash))}</b></p>}
      {cost === null && <p className="dp-hint">No supplier bill saved for this date yet. Enter and save it in <b>📦 Item totals</b> and the profit appears here.</p>}
      {failed && <p className="dp-hint">Could not read the supplier bill. Refresh and try again.</p>}
      <p className="dp-hint">Sales include delivery charges. Other costs (delivery person, packing, petrol) are not counted.</p>
    </div>
  );
}
