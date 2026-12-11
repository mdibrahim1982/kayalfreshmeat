import { useEffect, useMemo, useRef, useState } from "react";
import mapImg from "./kayalMap.js";
import { STREET_PINS, MAP_SIZE, ZONE_COLORS } from "./streetPins.js";
import { ZONES, zoneOfStreet, HOME_PICKUP } from "./zones.js";

const ZOOMS = [0.6, 0.8, 1, 1.3, 1.7];
const SHORT = street => (STREET_PINS[street] && STREET_PINS[street].short) || street.replace(/ street$/i, "").replace(/ road$/i, " Rd");

// A drop-shaped pin whose tip is at the bottom point; n = orders still to deliver on that street
function Pin({ color, n, done }) {
  const c = done ? "#6b7280" : color;
  return (
    <svg viewBox="0 0 40 56" className="dp-pinsvg" aria-hidden="true">
      <path d="M20 54C20 54 3 34 3 19a17 17 0 0 1 34 0c0 15-17 35-17 35z" fill={c} stroke="#fff" strokeWidth="3" />
      {n !== undefined && <text x="20" y="25" textAnchor="middle" fontSize="19" fontWeight="800" fill="#fff" fontFamily="system-ui,sans-serif">{done ? "✓" : n}</text>}
    </svg>
  );
}

// Map of the town: a numbered, zone-coloured pin beside every street that has orders.
// "Place pins" mode: drag one of the three coloured pins onto a street, pick the street, and its order count follows.
export default function MapView({ entries, isDelivered, isPaid, rupee, pinPos = {}, onPlace, onReset }) {
  const [zoom, setZoom] = useState(2);
  const [sel, setSel] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [edit, setEdit] = useState(false);
  const [drag, setDrag] = useState(null);      // { zone, street?, cx, cy } while a pin is being dragged
  const [drop, setDrop] = useState(null);      // { zone, x, y } a new pin waiting for its street
  const [choice, setChoice] = useState("");
  const canvas = useRef(null), box = useRef(null);

  const posOf = street => pinPos[street] || STREET_PINS[street] || null;
  // orders per street (every street, pinned or not, so a freshly placed pin shows its count at once) + orders whose street has no pin
  const { by, off } = useMemo(() => {
    const by = {}, off = [];
    entries.forEach(en => {
      if (en.homePickup || en.zone === HOME_PICKUP) return;            // home pickups are not delivered
      if (en.street) (by[en.street] = by[en.street] || []).push(en);
      if (!en.street || !(pinPos[en.street] || STREET_PINS[en.street])) off.push(en);
    });
    return { by, off };
  }, [entries, pinPos]);
  const todo = list => (list || []).filter(en => !isDelivered(en));
  // every street that has a position: shown when it still has orders to deliver, or when asked, or while placing pins
  const allStreets = useMemo(() => [...new Set([...Object.keys(STREET_PINS).filter(k => STREET_PINS[k]), ...Object.keys(pinPos)])], [pinPos]);
  const pins = allStreets.map(street => ({ street, zone: zoneOfStreet(street), list: by[street] || [], ...posOf(street) }))
    .filter(p => p.x !== undefined && (edit || showDone ? true : todo(p.list).length > 0));
  const cur = sel && allStreets.includes(sel) ? { street: sel, zone: zoneOfStreet(sel), list: by[sel] || [] } : null;
  const offTodo = off.filter(en => !isDelivered(en));
  const z = ZOOMS[zoom];

  // open (and after zooming) with the pins in the middle of the view instead of the map's top-left corner
  useEffect(() => {
    const el = box.current; if (!el || !pins.length || edit) return;
    const xs = pins.map(p => p.x / MAP_SIZE.w), ys = pins.map(p => p.y / MAP_SIZE.h);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    el.scrollTo({ left: cx * el.scrollWidth - el.clientWidth / 2, top: cy * el.scrollHeight - el.clientHeight / 2 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, pins.length === 0]);

  // dragging: follow the finger / mouse anywhere on the page, drop = where the pin tip is
  useEffect(() => {
    if (!drag) return undefined;
    const move = e => setDrag(d => d && { ...d, cx: e.clientX, cy: e.clientY });
    const up = e => {
      const r = canvas.current && canvas.current.getBoundingClientRect();
      setDrag(null);
      if (!r || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      const x = Math.round(((e.clientX - r.left) / r.width) * MAP_SIZE.w), y = Math.round(((e.clientY - r.top) / r.height) * MAP_SIZE.h);
      if (drag.street) { if (onPlace) onPlace(drag.street, x, y); }      // an existing pin moved
      else { setDrop({ zone: drag.zone, x, y }); setChoice(""); }       // a new pin: now pick its street
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", () => setDrag(null));
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [drag && drag.zone + (drag.street || ""), onPlace]); // eslint-disable-line react-hooks/exhaustive-deps

  const startDrag = (e, zone, street) => { e.preventDefault(); e.stopPropagation(); setSel(""); setDrag({ zone, street, cx: e.clientX, cy: e.clientY, moved: false }); };
  const zoneStreets = drop ? ZONES.find(zn => zn.id === drop.zone).streets : [];
  const saveDrop = () => { if (!choice) return; onPlace && onPlace(choice, drop.x, drop.y); setDrop(null); setSel(choice); };

  return (
    <section className="dp-card dp-mapview" aria-label="Map of orders">
      <div className="dp-maptop">
        <h3>🗺 Where to go</h3>
        <div className="dp-mapctl">
          <button type="button" className="btn ghost sm" aria-label="Zoom out" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
          <button type="button" className="btn ghost sm" aria-label="Zoom in" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>＋</button>
          <button type="button" className={"btn ghost sm" + (showDone ? " on" : "")} aria-pressed={showDone} onClick={() => setShowDone(v => !v)}>{showDone ? "Hide delivered" : "Show delivered"}</button>
          <button type="button" className={"btn ghost sm" + (edit ? " on" : "")} aria-pressed={edit} onClick={() => { setEdit(v => !v); setSel(""); setDrop(null); }}>{edit ? "✔ Done" : "📌 Place pins"}</button>
        </div>
      </div>
      {edit ? (
        <>
          <p className="dp-hint">Hold a coloured pin below, drag it onto the street on the map and let go, then choose the street's name. To move a pin that is already on the map, drag it. Tip: zoom out (−) first if the street is far away.</p>
          <div className="dp-palette">
            {Object.keys(ZONE_COLORS).map(zn => (
              <div key={zn} className="dp-palpin" onPointerDown={e => startDrag(e, zn)} style={{ touchAction: "none" }}>
                <Pin color={ZONE_COLORS[zn]} />
                <span>{zn}</span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="dp-hint">The number on a pin is how many orders are still to deliver on that street. Red = Zone 1, purple = Zone 2, teal = Zone 3, grey ✓ = all delivered. Scroll the map with your finger.</p>
      )}
      <div className="dp-mapscroll" ref={box}>
        <div className="dp-mapcanvas" ref={canvas} style={{ width: `${1000 * z}px` }}>
          <img src={mapImg} alt="Map of Kayalpatnam streets" draggable="false" />
          {pins.map(p => {
            const left = todo(p.list).length, moving = drag && drag.street === p.street;
            return (
              <button key={p.street} type="button" className={"dp-pin" + (sel === p.street ? " sel" : "") + (edit ? " edit" : "") + (moving ? " ghosted" : "")}
                style={{ left: `${(p.x / MAP_SIZE.w) * 100}%`, top: `${(p.y / MAP_SIZE.h) * 100}%`, "--pc": ZONE_COLORS[p.zone] || "#444", touchAction: edit ? "none" : "auto" }}
                onPointerDown={edit ? e => startDrag(e, p.zone, p.street) : undefined}
                onClick={() => setSel(sel === p.street ? "" : p.street)} aria-label={`${p.street}: ${left} orders to deliver`}>
                <Pin color={ZONE_COLORS[p.zone] || "#444"} n={left} done={left === 0 && p.list.length > 0} />
                <span className="dp-pinlbl">{SHORT(p.street)}</span>
              </button>
            );
          })}
        </div>
      </div>
      {drag && (
        <div className="dp-dragghost" style={{ left: drag.cx, top: drag.cy }} aria-hidden="true"><Pin color={ZONE_COLORS[drag.zone] || "#444"} /></div>
      )}
      {drop && (
        <div className="dp-pinsheet" role="dialog" aria-label="Which street is this?">
          <div className="dp-pinhead"><b style={{ color: ZONE_COLORS[drop.zone] }}>{drop.zone}</b> · Which street is this pin on?<button type="button" className="dp-x" aria-label="Cancel" onClick={() => setDrop(null)}>✕</button></div>
          <select className="dp-choose" value={choice} onChange={e => setChoice(e.target.value)} aria-label="Street">
            <option value="">Choose the street…</option>
            {zoneStreets.map(st => {
              const n = todo(by[st]).length;
              return <option key={st} value={st}>{st}{n ? ` · ${n} order${n === 1 ? "" : "s"}` : ""}{posOf(st) ? " · pinned" : ""}</option>;
            })}
          </select>
          <div className="dp-pinbtns">
            <button type="button" className="btn" disabled={!choice} onClick={saveDrop}>📌 Place pin here</button>
            <button type="button" className="btn ghost" onClick={() => setDrop(null)}>Cancel</button>
          </div>
        </div>
      )}
      {cur && !drop && (
        <div className="dp-pinsheet" role="dialog" aria-label={cur.street}>
          <div className="dp-pinhead"><b style={{ color: ZONE_COLORS[cur.zone] }}>{cur.zone}</b> · {cur.street}<button type="button" className="dp-x" aria-label="Close" onClick={() => setSel("")}>✕</button></div>
          {cur.list.length === 0 && <p className="dp-hint">No orders on this street for this date.</p>}
          <ul>
            {cur.list.map(en => (
              <li key={en.id} className={isDelivered(en) ? "done" : ""}>
                <span><b>{en.name}</b>{isDelivered(en) ? " · ✔ delivered" : ""}<br />
                  <a className="dp-call" href={`tel:+91${en.mobile}`}><span aria-hidden="true">📞</span> {en.mobile}</a> · {isPaid(en) ? "paid" : "collect"} {rupee(en.total)}<br />
                  <small>{en.address}</small></span>
              </li>
            ))}
          </ul>
          {edit && pinPos[cur.street] && <button type="button" className="btn ghost sm" onClick={() => { onReset && onReset(cur.street); setSel(""); }}>↺ Back to the original position</button>}
        </div>
      )}
      {offTodo.length > 0 && (
        <div className="dp-offmap">
          <b>Not on the map ({offTodo.length})</b>
          <small> These streets have no pin yet. Tap 📌 Place pins to add one.</small>
          <ul>{offTodo.map(en => <li key={en.id}>{en.name} · <i>{en.street || "street not set"}</i></li>)}</ul>
        </div>
      )}
    </section>
  );
}
