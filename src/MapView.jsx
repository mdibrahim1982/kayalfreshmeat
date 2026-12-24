import { useEffect, useMemo, useRef, useState } from "react";
import mapImg from "./kayalMap.js";
import { STREET_PINS, MAP_SIZE, ZONE_COLORS, shortOf } from "./streetPins.js";
import { ZONES, zoneOfStreet, HOME_PICKUP } from "./zones.js";
import { matchStreet } from "./deliveryLogic.js";

// An order's street may be spelt differently (e.g. "Pudukkadai street"): use the listed street name so the count lands on the right button
const KNOWN = new Set(ZONES.flatMap(z => z.streets));
const canonStreet = st => (!st || KNOWN.has(st) ? st : matchStreet(st) || st);

const ZOOMS = [0.6, 0.8, 1, 1.3, 1.7];

// Map of the town. Each street is a small zone-coloured button with its order count.
// "Place pins" mode: tap a street in the list, tap the map where it is, done. Drag a button to fine-tune it.
export default function MapView({ entries, isDelivered, isPaid, rupee, pinPos = {}, onPlace, onReset, codes = {}, onCode }) {
  const SHORT = st => codes[st] || shortOf(st);          // the code on the button (editable under "Street codes")
  const [zoom, setZoom] = useState(2);
  const [sel, setSel] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [edit, setEdit] = useState(false);
  const [armed, setArmed] = useState("");        // street waiting to be placed on the map
  const [onlyOrders, setOnlyOrders] = useState(true);
  const [fq, setFq] = useState("");
  const [drag, setDrag] = useState(null);        // { street, x, y } while a button is being dragged
  const [flash, setFlash] = useState("");
  const [draft, setDraft] = useState(null);      // { street, x, y }: the highlighted pin of the armed street, moved by drag or tap and saved with "Pin here"
  const canvas = useRef(null), box = useRef(null);

  const posOf = street => pinPos[street] || STREET_PINS[street] || null;
  const { by, off } = useMemo(() => {
    const by = {}, off = [];
    entries.forEach(en => {
      const st = canonStreet(en.street);   // home pickup orders count too, on their street
      if (st) (by[st] = by[st] || []).push(en);
      const pickupNoStreet = (en.homePickup || en.zone === HOME_PICKUP) && !st;   // nothing to place on the map
      if (!pickupNoStreet && (!st || !(pinPos[st] || STREET_PINS[st]))) off.push(en);
    });
    return { by, off };
  }, [entries, pinPos]);
  const todo = list => (list || []).filter(en => !isDelivered(en));

  // every street of the three zones, so any of them (e.g. Sivankovil street) can be placed
  const streetRows = useMemo(() => ZONES.flatMap(zn => zn.streets.map(st => ({ street: st, zone: zn.id }))), []);
  const extra = Object.keys(pinPos).filter(st => !streetRows.some(r => r.street === st)).map(st => ({ street: st, zone: zoneOfStreet(st) }));
  const allRows = [...streetRows, ...extra];

  const pins = [...new Set([...Object.keys(STREET_PINS), ...Object.keys(pinPos)])]
    .map(street => ({ street, zone: zoneOfStreet(street), list: by[street] || [], ...(drag && drag.street === street ? { x: drag.x, y: drag.y } : posOf(street) || {}) }))
    .filter(p => p.x !== undefined && !(draft && draft.street === p.street));   // a placed pin stays on the map for every delivery date; only its count goes to 0
  const cur = sel ? { street: sel, zone: zoneOfStreet(sel), list: by[sel] || [] } : null;
  const offTodo = off.filter(en => !isDelivered(en));
  const z = ZOOMS[zoom];

  useEffect(() => {
    const el = box.current; if (!el || !pins.length || edit) return;
    const xs = pins.map(p => p.x / MAP_SIZE.w), ys = pins.map(p => p.y / MAP_SIZE.h);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    el.scrollTo({ left: cx * el.scrollWidth - el.clientWidth / 2, top: cy * el.scrollHeight - el.clientHeight / 2 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, pins.length === 0]);

  useEffect(() => {
    if (!armed) { setDraft(null); return; }
    const cv = canvas.current, bx = box.current; if (!cv || !bx) return;
    const cr = cv.getBoundingClientRect(), br = bx.getBoundingClientRect();
    const old = pinPos[armed] || STREET_PINS[armed];
    const px = Math.min(Math.max(br.left + br.width / 2 - cr.left, 0), cr.width), py = Math.min(Math.max(br.top + br.height / 2 - cr.top, 0), cr.height);
    setDraft(old ? { street: armed, x: old.x, y: old.y } : { street: armed, x: Math.round(px / cr.width * MAP_SIZE.w), y: Math.round(py / cr.height * MAP_SIZE.h) });
    bx.scrollIntoView({ behavior: "smooth", block: "center" });   // bring the map into view so the highlighted pin can be seen and moved
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [armed]);

  useEffect(() => { if (!flash) return undefined; const t = setTimeout(() => setFlash(""), 3500); return () => clearTimeout(t); }, [flash]);

  const toMap = e => {
    const r = canvas.current && canvas.current.getBoundingClientRect(); if (!r) return null;
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return null;
    return { x: Math.round(((e.clientX - r.left) / r.width) * MAP_SIZE.w), y: Math.round(((e.clientY - r.top) / r.height) * MAP_SIZE.h) };
  };

  // tap on the map while a street is armed = move its highlighted pin there; "Pin here" saves it
  const mapTap = e => {
    if (!edit || !armed) return;
    const p = toMap(e); if (!p) return;
    setDraft({ street: armed, x: p.x, y: p.y });
  };
  const confirmPin = () => {
    if (!draft) return;
    onPlace && onPlace(draft.street, draft.x, draft.y);
    setFlash(`📌 ${draft.street} pinned. Drag its button to fine-tune.`); setSel(draft.street); setArmed("");
  };
  // dragging the highlighted pin of the armed street (nothing is saved until "Pin here")
  const startDraftDrag = e => {
    e.stopPropagation();
    const move = ev => { const q = toMap(ev); if (q) setDraft(d => (d ? { ...d, x: q.x, y: q.y } : d)); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };

  // dragging an existing button: the position lives in a ref and the screen is updated at most once per frame;
  // the pin is saved once, when the finger lifts (nothing is saved or set while React is rendering)
  const dragRef = useRef(null), raf = useRef(0), justDragged = useRef(false);
  const startDrag = (e, p) => {
    if (!edit || dragRef.current) return;
    e.stopPropagation();
    dragRef.current = { street: p.street, x: p.x, y: p.y, moved: false };
    const move = ev => {
      const d = dragRef.current; if (!d) return;
      const q = toMap(ev); if (!q) return;
      d.x = q.x; d.y = q.y; d.moved = true;
      if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; if (dragRef.current) setDrag({ ...dragRef.current }); });
    };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      const d = dragRef.current; dragRef.current = null;
      if (raf.current) { cancelAnimationFrame(raf.current); raf.current = 0; }
      setDrag(null);
      if (d && d.moved) { justDragged.current = true; setTimeout(() => { justDragged.current = false; }, 350); onPlace && onPlace(d.street, d.x, d.y); }
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };
  const arm = street => { setArmed(a => (a === street ? "" : street)); setSel(""); };

  const rows = allRows.filter(r => {
    const n = todo(by[r.street]).length;
    if (fq && !r.street.toLowerCase().includes(fq.toLowerCase())) return false;
    return fq ? true : !onlyOrders || n > 0 || !posOf(r.street) && (by[r.street] || []).length > 0;
  });
  const needPin = allRows.filter(r => !posOf(r.street) && todo(by[r.street]).length > 0);

  return (
    <section className="dp-card dp-mapview" aria-label="Map of orders">
      <div className="dp-maptop">
        <div className="dp-mapctl">
          <button type="button" className="btn ghost sm" aria-label="Zoom out" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
          <button type="button" className="btn ghost sm" aria-label="Zoom in" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>＋</button>
          <button type="button" className={"btn ghost sm" + (showDone ? " on" : "")} aria-pressed={showDone} onClick={() => setShowDone(v => !v)}>{showDone ? "Hide delivered" : "Show delivered"}</button>
          <button type="button" className={"btn ghost sm" + (edit ? " on" : "")} aria-pressed={edit} onClick={() => { setEdit(v => !v); setSel(""); setArmed(""); }}>{edit ? "✔ Done" : "📌 Place pins"}</button>
        </div>
      </div>

      <div className="dp-legend" aria-label="Legend">
        {Object.keys(ZONE_COLORS).map(zn => <span key={zn}><i style={{ background: ZONE_COLORS[zn] }} />{zn}</span>)}
        <span><i style={{ background: "#6b7280" }} />Done</span>
        <small>The number = orders still to deliver.</small>
      </div>

      <details className="dp-codes">
        <summary>🔤 Street codes <small>(tap a code to change it)</small></summary>
        <div>{allRows.map(r => <CodeBox key={r.street} street={r.street} zone={r.zone} code={SHORT(r.street)} onCode={onCode} />)}</div>
      </details>

      {!edit && needPin.length > 0 && (
        <div className="dp-needpin">
          <b>📍 {needPin.length} street{needPin.length === 1 ? "" : "s"} with orders not on the map yet</b>
          <div className="dp-needlist">
            {needPin.map(r => (
              <button key={r.street} type="button" style={{ "--pc": ZONE_COLORS[r.zone] || "#444" }} onClick={() => { setEdit(true); setArmed(r.street); }}>
                {r.street} <em>{todo(by[r.street]).length}</em> · place
              </button>
            ))}
          </div>
        </div>
      )}

      {edit && armed && (
        <div className="dp-armed" role="status">
          <span>📍 Drag the glowing pin (or tap the map) to <b>{armed}</b>, then press Pin here</span>
          <span className="dp-armedbtns">
            <button type="button" className="btn sm dp-pinhere" onClick={confirmPin}>📌 Pin here</button>
            <button type="button" className="btn ghost sm" onClick={() => setArmed("")}>Cancel</button>
          </span>
        </div>
      )}
      {edit && (
        <div className="dp-place">
          {!armed && <p className="dp-hint">1. Tap a street below. 2. Drag its glowing pin on the map (or tap the map), then press Pin here. Drag a button on the map to move it.</p>}
          <div className="dp-placebar">
            <input className="dp-fq" value={fq} onChange={e => setFq(e.target.value)} placeholder="Search a street…" aria-label="Search a street" autoComplete="off" />
            <button type="button" className={"btn ghost sm" + (onlyOrders && !fq ? " on" : "")} onClick={() => setOnlyOrders(v => !v)}>{onlyOrders ? "With orders" : "All streets"}</button>
          </div>
          <ul className="dp-streetlist">
            {rows.length === 0 && <li className="dp-empty">No street found. Try “All streets”.</li>}
            {rows.map(r => {
              const n = todo(by[r.street]).length, placed = !!posOf(r.street);
              return (
                <li key={r.street}>
                  <button type="button" className={"dp-strow" + (armed === r.street ? " on" : "")} style={{ "--pc": ZONE_COLORS[r.zone] || "#444" }} onClick={() => arm(r.street)}>
                    <i className="dp-dot" />
                    <span className="dp-sname">{r.street}<code className="dp-code">{SHORT(r.street)}</code></span>
                    {n > 0 && <em className="dp-scount">{n} order{n === 1 ? "" : "s"}</em>}
                    <span className={"dp-sstate" + (placed ? " ok" : "")}>{placed ? "📍 placed · move" : "＋ place"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {flash && <div className="dp-flash" role="status">{flash}</div>}

      <div className="dp-mapscroll" ref={box}>
        <div className={"dp-mapcanvas" + (armed ? " armed" : "") + (z < 1 ? " small" : "")} ref={canvas} style={{ width: `${1000 * z}px` }} onClick={mapTap}>
          <img src={mapImg} alt="Map of Kayalpatnam streets" draggable="false" />
          {draft && (
            <div className="dp-mchip draft edit" role="button" tabIndex={0} aria-label={`Move the pin of ${draft.street}`}
              style={{ left: `${(draft.x / MAP_SIZE.w) * 100}%`, top: `${(draft.y / MAP_SIZE.h) * 100}%`, "--pc": ZONE_COLORS[zoneOfStreet(draft.street)] || "#e8590c", touchAction: "none" }}
              onPointerDown={startDraftDrag} onClick={e => e.stopPropagation()}>
              <span className="dp-draftname">{draft.street}</span>
              <span className="dp-mchiptxt">{SHORT(draft.street)}</span><b className="dp-mchipn">↔</b>
            </div>
          )}
          {pins.map(p => {
            const left = todo(p.list).length, done = left === 0 && p.list.length > 0 && showDone, empty = left === 0 && !done;
            return (
              <button key={p.street} type="button"
                className={"dp-mchip" + (sel === p.street ? " sel" : "") + (edit ? " edit" : "") + (done ? " done" : "") + (empty ? " empty" : "") + (drag && drag.street === p.street ? " moving" : "")}
                style={{ left: `${(p.x / MAP_SIZE.w) * 100}%`, top: `${(p.y / MAP_SIZE.h) * 100}%`, "--pc": done ? "#6b7280" : ZONE_COLORS[p.zone] || "#444", touchAction: edit ? "none" : "auto" }}
                onPointerDown={e => startDrag(e, p)}
                onClick={e => { e.stopPropagation(); if (!armed && !justDragged.current) setSel(sel === p.street ? "" : p.street); }}
                aria-label={`${p.street}: ${left} orders to deliver`}>
                <span className="dp-mchiptxt">{SHORT(p.street)}</span>
                <b className="dp-mchipn">{done ? "✓" : left}</b>
              </button>
            );
          })}
        </div>
      </div>

      {cur && (
        <div className="dp-pinsheet" role="dialog" aria-label={cur.street}>
          <div className="dp-pinhead"><b style={{ color: ZONE_COLORS[cur.zone] }}>{cur.zone}</b> · {cur.street}<button type="button" className="dp-x" aria-label="Close" onClick={() => setSel("")}>✕</button></div>
          {cur.list.length === 0 && <p className="dp-hint">No orders on this street for this date.</p>}
          <ul>
            {cur.list.map(en => (
              <li key={en.id} className={isDelivered(en) ? "done" : ""}>
                <span><b className="dp-tip" tabIndex={0} title={tipText(en)}>{en.name}
                  <span className="dp-tipbox" role="tooltip">
                    {(en.items || []).map((i, k) => <span key={k} className="dp-tipline"><span>{String(i.name).trim()} {String(i.qtyText || "").trim()}</span>{i.amount > 0 && <i>{rupee(i.amount)}</i>}</span>)}
                    {en.deliveryCharge > 0 && <span className="dp-tipline"><span>Delivery charge</span><i>{rupee(en.deliveryCharge)}</i></span>}
                    <span className="dp-tipline tot"><span>Total</span><i>{rupee(en.total)}</i></span>
                  </span>
                </b>{isDelivered(en) ? " · ✔ delivered" : ""}<br />
                  <a className="dp-call" href={`tel:+91${en.mobile}`}><span aria-hidden="true">📞</span> {en.mobile}</a> · {isPaid(en) ? "paid" : "collect"} {rupee(en.total)}<br />
                  <small>{en.address}</small></span>
              </li>
            ))}
          </ul>
          {edit && (
            <div className="dp-pinbtns">
              <button type="button" className="btn ghost sm" onClick={() => { setArmed(cur.street); setSel(""); }}>📍 Move</button>
              {(pinPos[cur.street] || !STREET_PINS[cur.street]) && <button type="button" className="btn ghost sm" onClick={() => { onReset && onReset(cur.street); setSel(""); }}>{STREET_PINS[cur.street] ? "↺ Original position" : "🗑 Remove pin"}</button>}
            </div>
          )}
        </div>
      )}
      {offTodo.length > 0 && !edit && (
        <div className="dp-offmap">
          <b>Not on the map ({offTodo.length})</b>
          <ul>{offTodo.map(en => <li key={en.id}>{en.name} · <i>{en.street || "street not set"}</i></li>)}</ul>
        </div>
      )}
    </section>
  );
}

// plain-text version of the order (used as the fallback tooltip of the browser)
const tipText = en => (en.items || []).map(i => `${String(i.name).trim()} ${String(i.qtyText || "").trim()}`.trim() + (i.amount > 0 ? ` – ₹${i.amount}` : "")).join("\n");

// One street's code: edit it and tap away (or press Enter) to save. Empty = back to the standard code.
function CodeBox({ street, zone, code, onCode }) {
  const [v, setV] = useState(code);
  useEffect(() => { setV(code); }, [code]);
  const save = () => { const c = v.trim().toUpperCase(); if (onCode && c !== code) onCode(street, c); if (!c) setV(code); };
  return (
    <label className="dp-codebox" style={{ "--pc": ZONE_COLORS[zone] || "#444" }}>
      <input value={v} maxLength={6} onChange={e => setV(e.target.value.toUpperCase())} onBlur={save} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} aria-label={`Code for ${street}`} autoComplete="off" autoCapitalize="characters" />
      <span>{street}</span>
    </label>
  );
}
