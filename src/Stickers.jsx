import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { stickerParts } from "./deliveryLogic.js";
import "./stickers.css";

const rupee = n => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const chunk = (a, n) => { const out = []; for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n)); return out; };
const PER_PAGE = 20; // 4 columns x 5 rows of 50 mm on an A4 page (5 mm page margin)

function Sticker({ s }) {
  return (
    <div className="stk" data-tier={s.tier} data-longname={s.longName ? "1" : undefined}>
      <div className="stk-name">{s.pickup ? "🏠 " : ""}{s.name}{s.total > 1 ? <span> {s.part}/{s.total}</span> : null}</div>
      <ul className="stk-items">{s.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      <div className="stk-foot"><b>{rupee(s.amount)}</b><span>{s.pay}</span></div>
    </div>
  );
}

// Full-screen preview of the 5 x 5 cm stickers with a Print button (Print > "Save as PDF" also works)
export default function Stickers({ entries, dateLabel, onClose }) {
  const [mode, setMode] = useState("sheet"); // "sheet" = A4 page of stickers to cut, "single" = one sticker per page (label printer)
  const [guides, setGuides] = useState(true);
  const stickers = useMemo(() => entries.flatMap(stickerParts), [entries]);
  const pages = mode === "single" ? stickers.map(s => [s]) : chunk(stickers, PER_PAGE);

  useEffect(() => {
    document.body.classList.add("stk-open");
    const key = e => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => { document.body.classList.remove("stk-open"); window.removeEventListener("keydown", key); };
  }, [onClose]);

  return createPortal(
    <div className="stk-portal" role="dialog" aria-modal="true" aria-label="Packing box stickers">
      <style>{mode === "single" ? "@page{size:50mm 50mm;margin:0}" : "@page{size:A4;margin:5mm}"}</style>
      <div className="stk-controls">
        <b>🏷 Stickers 5 × 5 cm · {stickers.length} for {dateLabel}</b>
        <label><input type="radio" name="stk-mode" checked={mode === "sheet"} onChange={() => setMode("sheet")} /> A4 sheet ({PER_PAGE} per page)</label>
        <label><input type="radio" name="stk-mode" checked={mode === "single"} onChange={() => setMode("single")} /> One per page (label printer)</label>
        {mode === "sheet" && <label><input type="checkbox" checked={guides} onChange={e => setGuides(e.target.checked)} /> Cut lines</label>}
        <span className="stk-actions">
          <button className="btn sm" onClick={() => window.print()} disabled={!stickers.length}>🖨 Print / Save as PDF</button>{" "}
          <button className="btn ghost sm" onClick={onClose}>Close</button>
        </span>
        <small>In the print window choose <b>Scale: 100%</b> (not "Fit to page"), margins as set.</small>
      </div>
      {!stickers.length && <div className="stk-empty">No orders for this date.</div>}
      <div className={"stk-pages " + mode + (guides ? " guides" : "")}>
        {pages.map((pg, i) => <div className="stk-page" key={i}>{pg.map((s, j) => <Sticker key={j} s={s} />)}</div>)}
      </div>
    </div>,
    document.body
  );
}
