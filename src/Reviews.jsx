import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useI18n, REV } from "./i18n.jsx";
import { getVisitorId } from "./analytics.js";
import { STREET_OPTIONS } from "./zones.js";

// Customer reviews: shows Approved reviews from the "Reviews" sheet and lets anyone send a new one (saved as Pending).
// No login. Spam protection: hidden honeypot field, minimum fill-in time, one review per 10 minutes per device (checked here
// and again in the Apps Script).
const ENDPOINT = import.meta.env.VITE_ORDER_ENDPOINT;
const LAST_KEY = "kfm_review_last", WAIT_MS = 10 * 60 * 1000, SHOW_FIRST = 5, MAX_TEXT = 600;

// One shared request: the top bar and the list below use the same loaded data.
let cached, pending, subs = [];
const OPEN_EVT = "kfm-open-review", EDIT_EVT = "kfm-edit-review", MINE_EVT = "kfm-mine-changed";
export const openReviewForm = () => window.dispatchEvent(new Event(OPEN_EVT));
export const openReviewEdit = () => window.dispatchEvent(new Event(EDIT_EVT));

// The customer's own review (with the secret key the server gave) lets them edit it, max 2 times, no login.
// It is kept in memory only: refreshing or closing the page forgets it, and the edit option goes away.
const MAX_EDITS = 2;
let mineMem = null;
const readMine = () => mineMem;
const writeMine = m => { mineMem = m; window.dispatchEvent(new Event(MINE_EVT)); };
function useMine() {
  const [m, setM] = useState(readMine);
  useEffect(() => { const on = () => setM(readMine()); window.addEventListener(MINE_EVT, on); return () => window.removeEventListener(MINE_EVT, on); }, []);
  return m && (m.edits || 0) < MAX_EDITS ? { ...m, left: MAX_EDITS - (m.edits || 0) } : null;
}
function loadReviews() {
  if (cached !== undefined) return;
  if (pending) return;
  pending = true;
  const done = v => { cached = v || {}; pending = false; subs.forEach(f => f(cached)); };
  if (!ENDPOINT) { done({}); return; }
  const cb = "kfmReviews_" + Date.now(), sc = document.createElement("script");
  let fin = false;
  const finish = v => { if (fin) return; fin = true; clearTimeout(giveUp); try { delete window[cb]; } catch (e) { window[cb] = undefined; } sc.remove(); done(v); };
  window[cb] = r => finish(r && r.success && Array.isArray(r.reviews) ? r : {});
  sc.async = true; sc.onerror = () => finish({});
  const giveUp = setTimeout(() => finish({}), 8000);
  sc.src = ENDPOINT + "?reviews=1&callback=" + cb + "&t=" + Date.now();
  document.body.appendChild(sc);
}
function useReviewData() {
  const [data, setData] = useState(cached === undefined ? null : cached);   // null = loading, {} = none / failed
  useEffect(() => {
    subs.push(setData);
    if (cached !== undefined) setData(cached); else loadReviews();
    return () => { subs = subs.filter(f => f !== setData); };
  }, []);
  return data;
}

const Stars = ({ value, size }) => (
  <span className="rv-stars" style={size ? { fontSize: size } : undefined} role="img" aria-label={`${value} / 5`}>
    {[1, 2, 3, 4, 5].map(n => <span key={n} className={n <= Math.round(value) ? "on" : ""}>★</span>)}
  </span>
);

const fmtDate = (iso, lang) => {
  const d = new Date(`${iso}T00:00:00`);
  if (isNaN(d)) return iso || "";
  try { return d.toLocaleDateString(lang === "en" ? "en-IN" : "ta-IN", { day: "numeric", month: "short", year: "numeric" }); } catch (e) { return iso; }
};

// Small row above the product list: rating summary on the left (jumps to the reviews), "Write review" link on the right.
export function ReviewBar() {
  const { lang } = useI18n();
  const T = REV[lang === "en" ? "en" : "ta"];
  const data = useReviewData();
  const mine = useMine();
  const has = data && data.count > 0;
  // A link like  <site>/#write-review  (sent to customers on WhatsApp) opens the review popup straight away
  useEffect(() => {
    if (window.location.hash !== "#write-review") return undefined;
    const t = setTimeout(() => { openReviewForm(); try { window.history.replaceState(null, "", window.location.pathname + window.location.search); } catch (e) { /* ignore */ } }, 700);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="rv-bar">
      {has ? <a className="rv-barsum" href="#reviews"><Stars value={data.avg} /> <b>{data.avg.toFixed(1)}</b> <span>({data.count})</span></a> : <span />}
      <span className="rv-links">
        {mine && <button type="button" className="rv-link" onClick={openReviewEdit}>✏️ {T.editLink(mine.left)}</button>}
        <button type="button" className="rv-link" onClick={openReviewForm}>✍️ {T.link}</button>
      </span>
    </div>
  );
}

// The review form, shown as a popup
function ReviewModal({ open, mode, onClose }) {
  const { lang } = useI18n();
  const T = REV[lang === "en" ? "en" : "ta"];
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [street, setStreet] = useState("");
  const [sugOpen, setSugOpen] = useState(false);
  const [trap, setTrap] = useState("");             // honeypot: real visitors never see or fill this
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [editedMsg, setEditedMsg] = useState(false);
  const openedAt = useRef(0);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    openedAt.current = Date.now(); setErr(""); setSent(false);
    if (mode === "edit") { const m = readMine(); if (m) { setRating(m.rating || 0); setName(m.name || ""); setStreet(m.street || ""); setText(m.text || ""); } }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";                      // the page behind does not scroll
    const onKey = e => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const f = setTimeout(() => { const el = boxRef.current && boxRef.current.querySelector("button[role=radio]"); if (el) el.focus(); }, 50);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); clearTimeout(f); };
  }, [open, mode]);          // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const submit = async e => {
    e.preventDefault();
    if (busy) return;
    if (!rating) { setErr(T.errRate); return; }
    if (text.trim().length < 3) { setErr(T.errMsg); return; }
    if (/https?:\/\/|www\./i.test(text + " " + name + " " + street)) { setErr(T.errLinks); return; }
    const editing = mode === "edit" && readMine();
    let last = 0; try { last = Number(localStorage.getItem(LAST_KEY)) || 0; } catch (x) { /* private mode */ }
    if (!editing && Date.now() - last < WAIT_MS) { setErr(T.errFast); return; }
    if (!ENDPOINT) { setErr(T.errNet); return; }
    setBusy(true); setErr("");
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST", mode: "cors", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ type: editing ? "review-edit" : "review-submit", ...(editing ? { no: editing.no, token: editing.token } : {}), rating, name: name.trim(), street: street.trim(), text: text.trim(), website: trap, ms: Date.now() - openedAt.current, vid: getVisitorId() }),
      });
      const r = await res.json();
      if (r && r.success) {
        const fields = { rating, name: name.trim(), street: street.trim(), text: text.trim() };
        if (editing) {
          writeMine({ ...editing, ...fields, edits: MAX_EDITS - (typeof r.editsLeft === "number" ? r.editsLeft : MAX_EDITS - (editing.edits || 0) - 1) });
        } else {
          try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch (x) { /* ignore */ }
          if (r.no && r.token) writeMine({ no: r.no, token: r.token, ...fields, edits: 0 });
        }
        setEditedMsg(!!editing); setSent(true);
        if (!editing) { setRating(0); setName(""); setStreet(""); setText(""); }
      } else {
        const code = r && r.error;
        if (code === "edit_limit" && editing) writeMine({ ...editing, edits: MAX_EDITS });
        if (code === "edit_not_allowed") writeMine(null);
        setErr(code === "edit_limit" ? T.errLimit : code === "edit_not_allowed" ? T.errEditNA : code === "too_fast" ? T.errFast : code === "no_links" ? T.errLinks : code === "rating_required" ? T.errRate : code === "text_required" ? T.errMsg : T.errNet);
      }
    } catch (x) { setErr(T.errNet); }
    setBusy(false);
  };

  const shownStar = hover || rating;
  const q = street.trim().toLowerCase();
  const sugg = q ? STREET_OPTIONS.filter(o => o.street.toLowerCase().includes(q) && o.street.toLowerCase() !== q).slice(0, 6) : STREET_OPTIONS.slice(0, 6);
  const pick = v => { setStreet(v); setSugOpen(false); };
  return createPortal(
    <div className="rv-back" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="rv-modal" role="dialog" aria-modal="true" aria-labelledby="rv-mh" ref={boxRef}>
        <div className="rv-formhead">
          <h3 id="rv-mh">{sent ? "✅" : mode === "edit" ? "✏️" : "✍️"} {sent ? T.thanksTitle : mode === "edit" ? T.editTitle : T.formTitle}</h3>
          <button type="button" className="rv-x" aria-label={T.close} onClick={onClose}>✕</button>
        </div>

        {sent ? (
          <>
            <p className="rv-thanksmsg">{editedMsg ? T.thanksEdit : T.thanks}</p>
            <button type="button" className="rv-send" onClick={onClose}>{T.close}</button>
          </>
        ) : (
          <form onSubmit={submit} noValidate>
            {mode === "edit" && <p className="rv-editnote">{T.editNote(MAX_EDITS - (((readMine() || {}).edits) || 0))}</p>}
            <div className="rv-lbl" id="rv-rate-l">{T.rate} *</div>
            <div className="rv-pick" role="radiogroup" aria-labelledby="rv-rate-l" onMouseLeave={() => setHover(0)}>
              {[1, 2, 3, 4, 5].map(n => (
                <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} – ${T.stars[n - 1]}`}
                  className={n <= shownStar ? "on" : ""} onMouseEnter={() => setHover(n)} onClick={() => { setRating(n); setErr(""); }}>★</button>
              ))}
            </div>
            <div className="rv-starname" aria-live="polite">{shownStar ? T.stars[shownStar - 1] : ""}</div>

            <label className="rv-lbl" htmlFor="rv-name">{T.name}</label>
            <input id="rv-name" type="text" maxLength={40} value={name} placeholder={T.namePh} autoComplete="given-name" onChange={e => setName(e.target.value)} />

            <label className="rv-lbl" htmlFor="rv-street">{T.street}</label>
            <div className="rv-sugwrap">
              <input id="rv-street" type="text" maxLength={60} value={street} placeholder={T.streetPh} autoComplete="off" role="combobox" aria-expanded={sugOpen && sugg.length > 0} aria-controls="rv-sug"
                onChange={e => { setStreet(e.target.value); setSugOpen(true); }} onFocus={() => setSugOpen(true)} onBlur={() => setTimeout(() => setSugOpen(false), 150)} />
              {sugOpen && sugg.length > 0 && (
                <ul className="rv-sug" id="rv-sug" role="listbox">
                  {sugg.map(o => <li key={o.street} role="option" onMouseDown={e => { e.preventDefault(); pick(o.street); }} onTouchStart={() => pick(o.street)}>{o.street}</li>)}
                </ul>
              )}
            </div>

            <label className="rv-lbl" htmlFor="rv-text">{T.msg} *</label>
            <textarea id="rv-text" rows={4} maxLength={MAX_TEXT} value={text} placeholder={T.msgPh} onChange={e => { setText(e.target.value); setErr(""); }} />
            <div className="rv-cnt">{text.length}/{MAX_TEXT}</div>

            {/* honeypot: hidden from people, bots tend to fill it */}
            <div className="rv-hp" aria-hidden="true">
              <label htmlFor="rv-web">Website</label>
              <input id="rv-web" type="text" name="website" tabIndex={-1} autoComplete="off" value={trap} onChange={e => setTrap(e.target.value)} />
            </div>

            {err && <div className="rv-err" role="alert">⚠️ {err}</div>}
            <button type="submit" className="rv-send" disabled={busy}>{busy ? T.sending : mode === "edit" ? T.saveEdit : T.send}</button>
            <button type="button" className="rv-cancel" onClick={onClose} disabled={busy}>{T.cancel}</button>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}

// Top reviews: 3 five-star, 1 four-star and 1 three-star (newest of each); if a group is short, the best remaining fill the five places.
const TOP_MIX = [[5, 3], [4, 1], [3, 1]], TOP_N = 5;
function topReviews(list) {
  const out = [];
  TOP_MIX.forEach(([star, n]) => list.filter(r => r.rating === star).slice(0, n).forEach(r => out.push(r)));
  if (out.length < TOP_N) list.filter(r => !out.includes(r)).sort((a, b) => b.rating - a.rating).slice(0, TOP_N - out.length).forEach(r => out.push(r));
  return out.sort((a, b) => b.rating - a.rating);
}

// Which language a review is written in, by its letters: more Tamil letters than Latin letters = Tamil, otherwise English
const reviewLang = t => {
  const s = String(t || "");
  const ta = (s.match(/[\u0B80-\u0BFF]/g) || []).length, en = (s.match(/[A-Za-z]/g) || []).length;
  return ta > en ? "ta" : "en";
};
// Translate one approved review in place (asks the script, which uses its built-in translator; the result is kept for the visit)
const trCache = {};
function translateReview(idx, to) {
  const k = idx + ":" + to;
  if (trCache[k]) return Promise.resolve(trCache[k]);
  return new Promise((resolve, reject) => {
    if (!ENDPOINT) { reject(); return; }
    const cb = "kfmTr_" + Date.now() + "_" + Math.floor(Math.random() * 1e6), sc = document.createElement("script");
    let fin = false;
    const end = v => { if (fin) return; fin = true; clearTimeout(t); try { delete window[cb]; } catch (e) { window[cb] = undefined; } sc.remove(); if (v) { trCache[k] = v; resolve(v); } else reject(); };
    window[cb] = d => end(d && d.success && d.text ? String(d.text) : null);
    sc.async = true; sc.onerror = () => end(null);
    const t = setTimeout(() => end(null), 10000);
    sc.src = ENDPOINT + "?rvtr=" + idx + "&to=" + to + "&callback=" + cb;
    document.body.appendChild(sc);
  });
}

// Reviews list (above the footer) + the popup
export default function Reviews() {
  const { lang } = useI18n();
  const T = REV[lang === "en" ? "en" : "ta"];
  const data = useReviewData();
  const [view, setView] = useState("top");          // "top" | "all" | 1..5 (a star rating)
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("new");
  const [tr, setTr] = useState({});                // per card: {on, busy, text, err} for the in-place translation
  const [full, setFull] = useState({});             // review cards opened to their full text
  const rail = useRef(null);
  const slide = dir => { const el = rail.current; if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: "smooth" }); };
  const mine = useMine();

  useEffect(() => {
    const onNew = () => { setMode("new"); setOpen(true); };
    const onEdit = () => { if (readMine()) { setMode("edit"); setOpen(true); } };
    window.addEventListener(OPEN_EVT, onNew);
    window.addEventListener(EDIT_EVT, onEdit);
    return () => { window.removeEventListener(OPEN_EVT, onNew); window.removeEventListener(EDIT_EVT, onEdit); };
  }, []);

  const list = data && data.reviews ? data.reviews : [];
  const dist = [5, 4, 3, 2, 1].map(n => (data && data.dist && data.dist[n] !== undefined ? Number(data.dist[n]) : list.filter(r => r.rating === n).length));
  const total = data && data.count ? data.count : list.length;
  const pick = v => { setView(prev => (prev === v ? "top" : v)); setShowAll(false); };

  const pool = view === "top" ? topReviews(list) : view === "all" ? list : list.filter(r => r.rating === view);
  const shown = view === "top" || showAll ? pool : pool.slice(0, SHOW_FIRST);
  const heading = view === "top" ? T.topTitle : view === "all" ? T.allTitle : T.starTitle(view);

  return (
    <section className="rv" id="reviews" aria-labelledby="rv-h">
      <h2 id="rv-h">⭐ {T.title}</h2>

      {data === null && <p className="rv-mute">{T.loading}</p>}
      {data !== null && list.length === 0 && <p className="rv-mute">{T.none}</p>}

      {data && total > 0 && (
        <div className="rv-sumbox">
          <div className="rv-sum">
            <b>{data.avg ? data.avg.toFixed(1) : (list.reduce((a, r) => a + r.rating, 0) / (list.length || 1)).toFixed(1)}</b>
            <div><Stars value={data.avg || 0} size="1.25rem" /><span>{T.outOf} · {T.count(total)}</span></div>
          </div>
          <div className="rv-hist" role="group" aria-label={T.byStar}>
            {[5, 4, 3, 2, 1].map((n, i) => (
              <button key={n} type="button" className={"rv-hrow" + (view === n ? " on" : "")} disabled={!dist[i]} aria-pressed={view === n} onClick={() => pick(n)}>
                <span className="rv-hl">{n} ★</span>
                <span className="rv-bar2"><span style={{ width: `${total ? Math.round((dist[i] / total) * 100) : 0}%` }} /></span>
                <span className="rv-hp2">{total ? Math.round((dist[i] / total) * 100) : 0}%</span>
              </button>
            ))}
          </div>
          <div className="rv-hint">{T.hint}</div>
        </div>
      )}

      {list.length > 0 && (
        <div className="rv-listhead">
          <h3>{heading}{view !== "top" && view !== "all" ? ` (${pool.length})` : ""}</h3>
          {view !== "top" && <button type="button" className="rv-back2" onClick={() => { setView("top"); setShowAll(false); }}>← {T.backTop}</button>}
          {view === "top" && shown.length > 1 && (
            <span className="rv-arrows">
              <button type="button" onClick={() => slide(-1)} aria-label={T.prev}>‹</button>
              <button type="button" onClick={() => slide(1)} aria-label={T.next}>›</button>
            </span>
          )}
        </div>
      )}

      <div className={"rv-list " + (view === "top" ? "rv-rail" : "rv-scroll")} ref={rail} tabIndex={0} aria-label={heading}>
        {shown.map((r, i) => (
          <article className="rv-card" key={i}>
            <div className="rv-head"><Stars value={r.rating} /><time dateTime={r.date}>{fmtDate(r.date, lang)}</time></div>
            {(() => {
              const id = list.indexOf(r), st = tr[id] || {}, to = lang === "en" ? "en" : "ta";
              const shownText = st.on && st.text && st.to === to ? st.text : r.text;
              const flip = () => {
                if (st.on && st.to === to) { setTr(m => ({ ...m, [id]: { ...st, on: false } })); return; }
                setTr(m => ({ ...m, [id]: { busy: true } }));
                translateReview(id, to).then(text => setTr(m => ({ ...m, [id]: { on: true, text, to } })), () => setTr(m => ({ ...m, [id]: { err: true } })));
              };
              return (<>
                <p className={"rv-text" + (full[view + ":" + i] ? "" : " clamp")}>{shownText}</p>
                {id >= 0 && reviewLang(r.text) !== to && <button type="button" className="rv-readmore rv-tr" disabled={st.busy} onClick={flip}>
                  🌐 {st.busy ? T.trBusy : st.err ? T.trErr : st.on && st.to === to ? T.trOrig : T.trBtn}
                </button>}
              </>);
            })()}
            {String(r.text || "").length > 120 && <button type="button" className="rv-readmore" aria-expanded={!!full[view + ":" + i]} onClick={() => setFull(f => ({ ...f, [view + ":" + i]: !f[view + ":" + i] }))}>{full[view + ":" + i] ? T.readLess : T.readMore}</button>}
            <div className="rv-by">— {r.name || T.anon}{r.street && <span className="rv-st"> · {r.street}</span>}</div>
          </article>
        ))}
      </div>
      {view !== "top" && !showAll && pool.length > SHOW_FIRST && <button type="button" className="rv-more" onClick={() => setShowAll(true)}>{T.more} ({pool.length - SHOW_FIRST})</button>}
      {view === "top" && list.length > shown.length && <button type="button" className="rv-more" onClick={() => { setView("all"); setShowAll(false); }}>{T.seeAll} ({total})</button>}

      <button type="button" className="rv-open" onClick={() => { setMode("new"); setOpen(true); }}>{T.open}</button>
      {mine && <button type="button" className="rv-more" onClick={() => { setMode("edit"); setOpen(true); }}>✏️ {T.editLink(mine.left)}</button>}
      <ReviewModal open={open} mode={mode} onClose={() => setOpen(false)} />
    </section>
  );
}
