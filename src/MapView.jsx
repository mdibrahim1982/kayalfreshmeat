import { useEffect, useMemo, useRef, useState } from "react";
import mapImg from "./assets/kayal-map.jpg";
import { STREET_PINS, MAP_SIZE, ZONE_COLORS } from "./streetPins.js";
import { zoneOfStreet, HOME_PICKUP } from "./zones.js";

const ZOOMS = [0.6, 0.8, 1, 1.3, 1.7];
// A drop-shaped pin whose tip is on (x, y); n = number of orders still to deliver on that street
function Pin({ color, n, done }) {
  const c = done ? "#6b7280" : color;
  return (
    <svg viewBox="0 0 40 56" className="dp-pinsvg" aria-hidden="true">
      <path d="M20 54C20 54 3 34 3 19a17 17 0 0 1 34 0c0 15-17 35-17 35z" fill={c} stroke="#fff" strokeWidth="3" />
      <text x="20" y="25" textAnchor="middle" fontSize="19" fontWeight="800" fill="#fff" fontFamily="system-ui,sans-serif">{done ? "✓" : n}</text>
    </svg>
  );
}

// Map of the town: a numbered, zone-coloured pin beside every street that has orders. Tap a pin to see who is there.
export default function MapView({ entries, isDelivered, isPaid, rupee }) {
  const [zoom, setZoom] = useState(2);
  const [sel, setSel] = useState("");
  const [showDone, setShowDone] = useState(false);
  const { pins, off } = useMemo(() => {
    const by = {}, off = [];
    entries.forEach(en => {
      const p = STREET_PINS[en.street];
      if (en.homePickup || en.zone === HOME_PICKUP) return;            // home pickups are not delivered
      if (!p) { off.push(en); return; }
      (by[en.street] = by[en.street] || { street: en.street, ...p, zone: zoneOfStreet(en.street), list: [] }).list.push(en);
    });
    return { pins: Object.values(by), off };
  }, [entries]);
  const todo = list => list.filter(en => !isDelivered(en));
  const shownPins = pins.filter(p => showDone || todo(p.list).length > 0);
  const offTodo = off.filter(en => !isDelivered(en));
  const cur = pins.find(p => p.street === sel);
  const z = ZOOMS[zoom];
  // open (and after zooming) with the pins in the middle of the view instead of the map's top-left corner
  const box = useRef(null);
  useEffect(() => {
    const el = box.current; if (!el || !shownPins.length) return;
    const xs = shownPins.map(p => p.x / MAP_SIZE.w), ys = shownPins.map(p => p.y / MAP_SIZE.h);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const W = el.scrollWidth, H = el.scrollHeight;
    el.scrollTo({ left: cx * W - el.clientWidth / 2, top: cy * H - el.clientHeight / 2 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, shownPins.length]);
  return (
    <section className="dp-card dp-mapview" aria-label="Map of orders">
      <div className="dp-maptop">
        <h3>🗺 Where to go</h3>
        <div className="dp-mapctl">
          <button type="button" className="btn ghost sm" aria-label="Zoom out" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
          <button type="button" className="btn ghost sm" aria-label="Zoom in" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>＋</button>
          <button type="button" className={"btn ghost sm" + (showDone ? " on" : "")} aria-pressed={showDone} onClick={() => setShowDone(v => !v)}>{showDone ? "Hide delivered" : "Show delivered"}</button>
        </div>
      </div>
      <p className="dp-hint">The number on a pin is how many orders are still to deliver on that street. Red = Zone 1, purple = Zone 2, teal = Zone 3, grey ✓ = all delivered. Scroll the map with your finger.</p>
      <div className="dp-mapscroll" ref={box}>
        <div className="dp-mapcanvas" style={{ width: `${1000 * z}px` }}>
          <img src={mapImg} alt="Map of Kayalpatnam streets" draggable="false" />
          {shownPins.map(p => {
            const left = todo(p.list).length;
            return (
              <button key={p.street} type="button" className={"dp-pin" + (sel === p.street ? " sel" : "")} style={{ left: `${(p.x / MAP_SIZE.w) * 100}%`, top: `${(p.y / MAP_SIZE.h) * 100}%`, "--pc": ZONE_COLORS[p.zone] || "#444" }}
                onClick={() => setSel(sel === p.street ? "" : p.street)} aria-label={`${p.street}: ${left} orders to deliver`}>
                <Pin color={ZONE_COLORS[p.zone] || "#444"} n={left} done={left === 0} />
                <span className="dp-pinlbl">{p.short}</span>
              </button>
            );
          })}
        </div>
      </div>
      {cur && (
        <div className="dp-pinsheet" role="dialog" aria-label={cur.street}>
          <div className="dp-pinhead"><b style={{ color: ZONE_COLORS[cur.zone] }}>{cur.zone}</b> · {cur.street}<button type="button" className="dp-x" aria-label="Close" onClick={() => setSel("")}>✕</button></div>
          <ul>
            {cur.list.map(en => (
              <li key={en.id} className={isDelivered(en) ? "done" : ""}>
                <span><b>{en.name}</b>{isDelivered(en) ? " · ✔ delivered" : ""}<br />
                  <a className="dp-call" href={`tel:+91${en.mobile}`}><span aria-hidden="true">📞</span> {en.mobile}</a> · {isPaid(en) ? "paid" : "collect"} {rupee(en.total)}<br />
                  <small>{en.address}</small></span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {offTodo.length > 0 && (
        <div className="dp-offmap">
          <b>Not on the map ({offTodo.length})</b>
          <small> Streets that are not named on the municipality map. Find them in their zone tab.</small>
          <ul>{offTodo.map(en => <li key={en.id}>{en.name} · <i>{en.street || "street not set"}</i></li>)}</ul>
        </div>
      )}
    </section>
  );
}
