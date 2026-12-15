import { useState, useEffect, useCallback } from "react";
import { adminCall } from "./analytics.js";

// Review moderation inside the admin dashboard (#admin). Uses the same admin key as the rest of the page
// (sent in the POST body only). Approve = shown on the website; Reject = hidden; Delete = removed from the sheet.
const FILTERS = [["Pending", "Pending"], ["Approved", "Approved"], ["Rejected", "Rejected"], ["All", "All"]];
const Stars = ({ n }) => <span className="rvm-stars" aria-label={`${n} of 5 stars`}>{[1, 2, 3, 4, 5].map(i => <span key={i} className={i <= n ? "on" : ""}>★</span>)}</span>;

export default function AdminReviews({ adminKey, onAuthFail }) {
  const [list, setList] = useState(null);
  const [pending, setPending] = useState(0);
  const [filter, setFilter] = useState("Pending");
  const [busy, setBusy] = useState("");     // review number being changed
  const [confirmDel, setConfirmDel] = useState("");
  const [err, setErr] = useState("");

  const fail = r => {
    const code = r && r.error;
    if (code === "unauthorized" || code === "not_configured" || code === "too_many_attempts") { onAuthFail(r); return; }
    setErr(code === "review_changed" ? "The customer just edited this review, so it was not approved. The list has been refreshed. Please read it again." : code === "review_not_found" ? "That review changed in the sheet. The list has been refreshed." : code === "busy" ? "The sheet is busy. Please try again." : "Something went wrong. Please try again.");
  };

  const load = useCallback(async () => {
    setErr("");
    try {
      const r = await adminCall("analytics-reviews-list", adminKey);
      if (r && r.success) { setList(r.reviews); setPending(r.pending); } else fail(r);
    } catch (e) { setErr("Could not reach the server. Check your connection."); }
  }, [adminKey]);          // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  const act = async (rv, type, extra) => {
    setBusy(rv.no); setErr(""); setConfirmDel("");
    try {
      const r = await adminCall(type, adminKey, { row: rv.row, no: rv.no, ver: rv.edits || 0, ...extra });
      if (r && r.success) { await load(); } else { fail(r); if (r && (r.error === "review_not_found" || r.error === "review_changed")) await load(); }
    } catch (e) { setErr("Could not reach the server. Check your connection."); }
    setBusy("");
  };

  const shown = (list || []).filter(r => filter === "All" || r.status === filter);
  const count = s => (list || []).filter(r => r.status === s).length;

  return (
    <>
      <h2 className="adm-h">💬 Customer reviews {pending > 0 && <span className="rvm-badge">{pending} pending</span>}</h2>
      <div className="adm-card rvm">
        <div className="rvm-tabs" role="tablist">
          {FILTERS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={filter === id} className={filter === id ? "on" : ""} onClick={() => { setFilter(id); setConfirmDel(""); }}>
              {label}{list && id !== "All" ? ` (${count(id)})` : ""}
            </button>
          ))}
          <button className="rvm-ref" onClick={load} aria-label="Refresh reviews">↻</button>
        </div>

        {err && <div className="adm-error" role="alert">{err}</div>}
        {list === null && !err && <p className="rvm-mute">Loading…</p>}
        {list !== null && shown.length === 0 && <p className="rvm-mute">{filter === "Pending" ? "No reviews waiting for approval. 🎉" : "No reviews here."}</p>}

        {shown.map(r => (
          <article className={`rvm-item st-${r.status.toLowerCase()}`} key={r.no + r.row}>
            <div className="rvm-top">
              <Stars n={r.rating} />
              <span className={`rvm-st st-${r.status.toLowerCase()}`}>{r.status}</span>
            </div>
            <p className="rvm-text">{r.text}</p>
            <div className="rvm-meta">— {r.name || "Customer"}{r.street ? ` · ${r.street}` : ""} · {r.created}</div>
            <div className="rvm-act">
              {r.status !== "Approved" && <button className="btn sm rvm-ok" disabled={!!busy} onClick={() => act(r, "analytics-review-set", { status: "Approved" })}>{busy === r.no ? "…" : "✔ Approve"}</button>}
              {r.status !== "Rejected" && <button className="btn warn sm" disabled={!!busy} onClick={() => act(r, "analytics-review-set", { status: "Rejected" })}>✖ Reject</button>}
              {r.status !== "Pending" && <button className="btn ghost sm" disabled={!!busy} onClick={() => act(r, "analytics-review-set", { status: "Pending" })}>↩ Pending</button>}
              {confirmDel === r.no
                ? <button className="btn danger sm" disabled={!!busy} onClick={() => act(r, "analytics-review-delete")}>Yes, delete</button>
                : <button className="btn ghost sm" disabled={!!busy} onClick={() => setConfirmDel(r.no)}>🗑 Delete</button>}
            </div>
          </article>
        ))}
        <small className="rvm-mute">Approved reviews appear on the website within about 2 minutes. Reviews can also be edited directly in the Reviews sheet.</small>
      </div>
    </>
  );
}
