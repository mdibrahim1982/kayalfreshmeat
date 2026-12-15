import { useState, useEffect, useRef } from "react";
import { useI18n, REV } from "./i18n.jsx";
import { getVisitorId } from "./analytics.js";

// Customer reviews: shows Approved reviews from the "Reviews" sheet and lets anyone send a new one (saved as Pending).
// No login. Spam protection: hidden honeypot field, minimum fill-in time, one review per 10 minutes per device (checked here
// and again in the Apps Script).
const ENDPOINT = import.meta.env.VITE_ORDER_ENDPOINT;
const LAST_KEY = "kfm_review_last", WAIT_MS = 10 * 60 * 1000, SHOW_FIRST = 4, MAX_TEXT = 600;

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

export default function Reviews() {
  const { lang } = useI18n();
  const T = REV[lang === "en" ? "en" : "ta"];
  const [data, setData] = useState(null);          // null = loading, {} = failed / empty
  const [showAll, setShowAll] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [trap, setTrap] = useState("");             // honeypot: real visitors never see or fill this
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const openedAt = useRef(0);

  // Load approved reviews (JSONP, like the stock list)
  useEffect(() => {
    if (!ENDPOINT) { setData({}); return undefined; }
    const cb = "kfmReviews_" + Date.now(), sc = document.createElement("script");
    let done = false;
    const finish = v => { if (!done) { done = true; setData(v || {}); } };
    window[cb] = r => finish(r && r.success && Array.isArray(r.reviews) ? r : {});
    sc.async = true; sc.onerror = () => finish({});
    sc.src = ENDPOINT + "?reviews=1&callback=" + cb + "&t=" + Date.now();
    const giveUp = setTimeout(() => finish({}), 8000);
    document.body.appendChild(sc);
    return () => { clearTimeout(giveUp); delete window[cb]; sc.remove(); };
  }, []);

  const openForm = () => { openedAt.current = Date.now(); setFormOpen(true); setErr(""); };

  const submit = async e => {
    e.preventDefault();
    if (busy) return;
    if (!rating) { setErr(T.errRate); return; }
    if (text.trim().length < 3) { setErr(T.errMsg); return; }
    if (/https?:\/\/|www\./i.test(text + " " + name)) { setErr(T.errLinks); return; }
    let last = 0; try { last = Number(localStorage.getItem(LAST_KEY)) || 0; } catch (x) { /* private mode */ }
    if (Date.now() - last < WAIT_MS) { setErr(T.errFast); return; }
    if (!ENDPOINT) { setErr(T.errNet); return; }
    setBusy(true); setErr("");
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST", mode: "cors", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ type: "review-submit", rating, name: name.trim(), text: text.trim(), website: trap, ms: Date.now() - openedAt.current, vid: getVisitorId() }),
      });
      const r = await res.json();
      if (r && r.success) {
        try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch (x) { /* ignore */ }
        setSent(true); setFormOpen(false); setRating(0); setName(""); setText("");
      } else {
        const code = r && r.error;
        setErr(code === "too_fast" ? T.errFast : code === "no_links" ? T.errLinks : code === "rating_required" ? T.errRate : code === "text_required" ? T.errMsg : T.errNet);
      }
    } catch (x) { setErr(T.errNet); }
    setBusy(false);
  };

  const list = data && data.reviews ? data.reviews : [];
  const shown = showAll ? list : list.slice(0, SHOW_FIRST);
  const shownStar = hover || rating;

  return (
    <section className="rv" id="reviews" aria-labelledby="rv-h">
      <h2 id="rv-h">⭐ {T.title}</h2>

      {data && data.count > 0 && (
        <div className="rv-sum">
          <b>{data.avg.toFixed(1)}</b> <Stars value={data.avg} size="1.25rem" />
          <span>{T.outOf} · {T.count(data.count)}</span>
        </div>
      )}

      {data === null && <p className="rv-mute">{T.loading}</p>}
      {data !== null && list.length === 0 && <p className="rv-mute">{T.none}</p>}

      <div className="rv-list">
        {shown.map((r, i) => (
          <article className="rv-card" key={i}>
            <div className="rv-head"><Stars value={r.rating} /><time dateTime={r.date}>{fmtDate(r.date, lang)}</time></div>
            <p className="rv-text">{r.text}</p>
            <div className="rv-by">— {r.name || T.anon}</div>
          </article>
        ))}
      </div>
      {!showAll && list.length > SHOW_FIRST && <button type="button" className="rv-more" onClick={() => setShowAll(true)}>{T.more} ({list.length - SHOW_FIRST})</button>}

      {sent && <div className="rv-thanks" role="status">✅ {T.thanks}</div>}

      {!formOpen && !sent && <button type="button" className="rv-open" onClick={openForm}>{T.open}</button>}

      {formOpen && (
        <form className="rv-form" onSubmit={submit} noValidate>
          <div className="rv-formhead"><h3>{T.formTitle}</h3><button type="button" className="rv-x" aria-label={T.cancel} onClick={() => { setFormOpen(false); setErr(""); }}>✕</button></div>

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

          <label className="rv-lbl" htmlFor="rv-text">{T.msg} *</label>
          <textarea id="rv-text" rows={4} maxLength={MAX_TEXT} value={text} placeholder={T.msgPh} onChange={e => { setText(e.target.value); setErr(""); }} />
          <div className="rv-cnt">{text.length}/{MAX_TEXT}</div>

          {/* honeypot: hidden from people, bots tend to fill it */}
          <div className="rv-hp" aria-hidden="true">
            <label htmlFor="rv-web">Website</label>
            <input id="rv-web" type="text" name="website" tabIndex={-1} autoComplete="off" value={trap} onChange={e => setTrap(e.target.value)} />
          </div>

          {err && <div className="rv-err" role="alert">⚠️ {err}</div>}
          <button type="submit" className="rv-send" disabled={busy}>{busy ? T.sending : T.send}</button>
          <button type="button" className="rv-cancel" onClick={() => { setFormOpen(false); setErr(""); }} disabled={busy}>{T.cancel}</button>
        </form>
      )}
    </section>
  );
}
