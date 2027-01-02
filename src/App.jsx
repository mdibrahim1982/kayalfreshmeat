import { useState, useEffect, useRef } from "react";
import { useI18n, LangSwitch, PRODUCT_EN, DICT } from "./i18n.jsx";
import Art from "./Art.jsx";
import { incQty, decQty } from "./deliveryLogic.js"; // the same + / − rules as the delivery planner
import bannerImg from "./assets/banner-hd.webp"; // 2x, sharpened
import { BUSINESS, POLICY_LINKS } from "./business.js";
import Reviews, { ReviewBar } from "./Reviews.jsx";
import bannerImgEn from "./assets/banner-hd-en.webp"; // English header (tagline in English)
import QRCode from "qrcode";
import qrImg from "./assets/gpay-qr.png";
import sirenImg from "./assets/siren.png"; // notice siren icon
import gpayIcon from "./assets/gpay-icon.png";


// Real photos: drop files named <id>.jpg / .png / .webp into src/assets/products/
const photos = import.meta.glob("./assets/products/*.{jpg,jpeg,png,webp}", { eager: true, import: "default" });
const photoFor = id => Object.entries(photos).find(([p]) => p.split("/").pop().split(".")[0] === id)?.[1];

// Optional: Google Apps Script URL that silently saves every order (see README)
const ORDER_ENDPOINT = import.meta.env.VITE_ORDER_ENDPOINT;
// Delivery charge: a flat ₹20 is added when the order value is below ₹500
export const DELIVERY_CHARGE = 20, FREE_DELIVERY_FROM = 500;

// Ordering window: the shop is closed from Saturday 9 pm till Sunday 11.59 am (Indian Standard Time)
const isDeliveryClosed = (d = new Date()) => {
  const ist = new Date(d.getTime() + 5.5 * 3600 * 1000); // shift to IST, then read with the UTC getters
  const day = ist.getUTCDay(), mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  return (day === 6 && mins >= 21 * 60) || (day === 0 && mins < 12 * 60);
};
const PHONE = "7601915355", WA = "917601915355";
const PHONE_SHOW = "7601 915355";
const PAYEE = { name: "FATHIMA FARZANA S.J", mobile: "9444492854" };
// Dynamic UPI QR: same payee as the old static QR, but the order amount is filled in automatically
const UPI_ID = "fathma.ibrahm-1@okicici", UPI_AID = "uGICAgIDNwczzAQ";
// tn = payer-side "note", tr = transaction reference (shows in the receiver's GPay Business / bank record).
// If any UPI app ever declines the payment, delete the `&tr=${orderId}` part.
const upiLink = (amount, orderId) =>
  `upi://pay?pa=${UPI_ID}&pn=${encodeURIComponent("Fathima Farzana s.j")}&aid=${UPI_AID}&am=${Number(amount).toFixed(2)}&cu=INR&tr=${orderId}&tn=${encodeURIComponent("Order ID " + orderId)}`;
const SHOP = "காயல் ஃப்ரெஷ் மீட்";
const COD_STATUS = "கேஷ் ஆன் டெலிவரி"; // not "pending", so stock is counted for COD orders
const FIELD_ORDER = ["dateAgree", "name", "mobile", "address", "area", "landmark", "location"];
const KNOWN_KEY = m => "kfm-known-" + m; // this phone has ordered before with this mobile number

// Google Maps turn-by-turn navigation link for the delivery person, built from the shared GPS coordinates
const navUrl = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;

export const PRODUCTS = [
  { id: "beef", name: "பீஃப்", kind: "kg", price: 450, q250: 115, q350: true },
  { id: "thanikari", name: "தனி கறி", kind: "kg", price: 500, q350: true },
  { id: "kottu", name: "கொத்துக்கறி", kind: "kg", price: 500, q350: true },
  { id: "liver", name: "ஈரல்", kind: "kg", price: 500 },
  { id: "brain", name: "மூளை", kind: "unit", variants: [
    { id: "brain-s", label: "சிறியது", price: 120 },
    { id: "brain-l", label: "பெரியது", price: 150 } ] },
  { id: "spleen", name: "பல்குத்தி / மண்ணீரல்", kind: "unit", variants: [
    { id: "spleen-s", label: "சிறியது (60–80 கிராம்)", price: 120 },
    { id: "spleen-l", label: "பெரியது (160–190 கிராம்)", price: 170 } ] },
  { id: "kudal", name: "குடல்", kind: "kg", price: 200, min: 0.25, step: 0.25 },
  { id: "combo", name: "காம்போ பேக்", sub: "ஈரல் + மாங்கா + கிட்னி", ribbon: "புதிது", kind: "kg", price: 500, min: 0.25, step: 0.25 },
  { id: "pickle", name: "எலும்பில்லா பீஃப் ஊறுகாய்", sub: "வீட்டில் தயாரித்தது · பாதுகாப்புப் பொருள் இல்லை", ribbon: "புதிது", kind: "unit", variants: [
    { id: "pickle-100", label: "100 கிராம்", price: 90, mrp: 100, unit: "பாட்டில்" },
    { id: "pickle-250", label: "250 கிராம்", price: 225, mrp: 250, unit: "பாட்டில்" },
    { id: "pickle-500", label: "500 கிராம்", price: 450, mrp: 500, unit: "பாட்டில்" } ] },
  { id: "tail", name: "வால்", sub: "சூப் தயாரிக்க சிறந்தது", kind: "unit", variants: [
    { id: "tail-s", label: "சிறியது", price: 200 },
    { id: "tail-l", label: "பெரியது", price: 300 } ] },
];

export const LINES = PRODUCTS.flatMap(p => p.variants
  ? p.variants.map(v => ({ id: v.id, pid: p.id, name: v.label ? `${p.name} – ${v.label}` : p.name, price: v.price, kind: "unit", unit: v.unit || "பீஸ்" }))
  : [{ id: p.id, pid: p.id, name: p.name, price: p.price, kind: p.kind, unit: p.unit || "கிலோ", q250: p.q250, q350: p.q350, min: p.min, step: p.step }]);

// fmtQty(line, q)    -> Tamil text, used in the WhatsApp message and the sheet (what the shop owner reads)
// fmtQty(line, q, t) -> text in the customer's language, used on screen
export const fmtQty = (l, q, t) => {
  const kgW = t ? t("unitKg") : "கிலோ", gW = t ? t("unitG") : "கிராம்";
  if (l.kind !== "kg") return `${q} ${t && l.unit === "பீஸ்" ? t(q === 1 ? "unitPc" : "unitPcs") : t && l.unit === "பாட்டில்" ? t(q === 1 ? "unitBtl" : "unitBtls") : l.unit}`;
  const g = Math.round(q * 1000), kg = Math.floor(g / 1000), rem = g % 1000;
  if (!kg) return `${rem} ${gW}`;
  return `${kg} ${kgW}${rem ? ` ${rem} ${gW}` : ""}`;
};

// Names shown on screen. Orders, the sheet and the weekly stock always use the Tamil names.
const prodName = (p, lang) => (lang === "en" && PRODUCT_EN[p.id]?.name) || p.name;
const prodSub = (p, lang) => (lang === "en" && PRODUCT_EN[p.id]?.sub) || p.sub;
const prodRibbon = (p, lang) => (lang === "en" && PRODUCT_EN[p.id]?.ribbon) || p.ribbon;
const prodPer = (p, lang) => (lang === "en" && PRODUCT_EN[p.id]?.per) || p.per;
const varLabel = (p, v, lang) => (lang === "en" && PRODUCT_EN[p.id]?.variants?.[v.id]) || v.label;
const lineName = (l, lang) => {
  const e = lang === "en" && PRODUCT_EN[l.pid];
  if (!e) return l.name;
  const vl = e.variants && e.variants[l.id];
  return vl ? `${e.name} – ${vl}` : e.name;
};
const nameByTa = (taName, lang) => { const p = PRODUCTS.find(x => x.name === taName); return p ? prodName(p, lang) : taName; };

const nextSunday = (base = new Date()) => { const d = new Date(base), add = (7 - d.getDay()) % 7 || 7; d.setDate(d.getDate() + add); return d; };

const PhonePeIcon = () => (
  <svg className="appicon" viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="24" fill="#5f259f" />
    <path d="M17 12h15v4H22v5h8v4h-8v11h-5z" fill="#fff" />
  </svg>
);
const GPayIcon = () => <img className="appicon" src={gpayIcon} alt="" />;

function Qty({ line, q, set, disabled = false }) {
  const { t } = useI18n();

  return (
    <div className="qty">
      <button
        aria-label={t("qtyDec")}
        disabled={disabled}
        onClick={() => set(line.id, decQty(line, q))}
      >−</button>

      <span>{q ? fmtQty(line, q, t) : "0"}</span>

      <button
        aria-label={t("qtyInc")}
        disabled={disabled}
        onClick={() => set(line.id, incQty(line, q))}
      >+</button>
    </div>
  );
}

const SAVE_KEY = "kfm-order-v1";
const loadSaved = () => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch (e) { return {}; } };

// Shown instead of the shop while the delivery window is closed (Saturday 9 pm -> Sunday 11.59 am)
function ClosedPage({ extra }) {
  const { lang, t } = useI18n();
  return (
    <div className="closedpage" role="alert">
      <LangSwitch className="langsw-abs" />
      <div className="closedcard">
        <img className="closed-logo" src={`${import.meta.env.BASE_URL}favicon.png`} alt={t("shop")} />
        <div className="closed-shop">{t("shop")}</div>
        <div className="closed-ico" aria-hidden="true">🛵</div>
        <h2>{t("closedTitle")}</h2>
        <p className="closed-ta">{t("closedMsg")}</p>
        {lang === "ta" && <p className="closed-en">{DICT.ta.closedMsgEn}</p>}
        {extra}
      </div>
    </div>
  );
}

// Product menu under the notice: swipe sideways, arrows show when more items are hidden
function ProductMenu({ items, selected, onPick }) {
  const { t } = useI18n();
  const ref = useRef(null);
  const [edge, setEdge] = useState({ l: false, r: true });
  const update = () => {
    const el = ref.current; if (!el) return;
    setEdge({ l: el.scrollLeft > 4, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  useEffect(() => {
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [items.length]);
  // keep the chosen chip centred in the menu
  useEffect(() => {
    const el = ref.current; if (!el || !selected) return;
    const chip = el.querySelector(`[data-pid="${selected}"]`); if (!chip) return;
    el.scrollTo({ left: chip.offsetLeft - (el.clientWidth - chip.offsetWidth) / 2, behavior: "smooth" });
  }, [selected]);
  const nudge = (dir) => ref.current && ref.current.scrollBy({ left: dir * 220, behavior: "smooth" });
  return (
    <nav className="pmenu" aria-label={t("menuAria")}>
      <div className="pmenu-wrap">
        {edge.l && <button type="button" className="parrow l" aria-label={t("prevItems")} onClick={() => nudge(-1)}>‹</button>}
        <div className="pmenu-in" ref={ref} onScroll={update}>
          {items.map(it => (
            <button key={it.id} data-pid={it.id} type="button" aria-current={selected === it.id ? "true" : undefined}
              className={"pchip" + (it.off ? " off" : "") + (selected === it.id ? " on" : "")} onClick={() => onPick(it.id)}>{it.name}</button>
          ))}
        </div>
        {edge.r && <button type="button" className="parrow r" aria-label={t("moreItems")} onClick={() => nudge(1)}>›</button>}
      </div>
    </nav>
  );
}

// Calm, reassuring full-screen message used while we save the order, open WhatsApp or return home
function CalmLoader({ title, sub, note, steps, solid, icon = "🥩" }) {
  return (
    <div className={"calmov" + (solid ? " solid" : "")} role="alertdialog" aria-modal="true" aria-live="assertive" aria-busy="true">
      <div className="calmcard">
        <div className="calm-ring" aria-hidden="true"><span className="calm-orbit" /><span className="calm-core">{icon}</span></div>
        <h3>{title}</h3>
        {sub && <p>{sub}</p>}
        {steps && (
          <div className="calm-steps">
            {steps.map((t, i) => <span key={i} className={"calm-step " + (t.state || "")}>{t.state === "done" ? "✓ " : ""}{t.label}</span>)}
          </div>
        )}
        {note && <div className="calm-note">{note}</div>}
      </div>
    </div>
  );
}

export default function App() {
  const { lang, t } = useI18n();
  const saved = useState(loadSaved)[0];
  const [cart, setCart] = useState({}); // cart is never restored: a refresh starts empty
  const [f, setF] = useState({ name: "", mobile: "", alt: "", address: "", landmark: "", area: t("areaDefault"), notes: "", ...(saved.f || {}) });
  const [errs, setErrs] = useState({});
  const [loc, setLoc] = useState(null);             // optional shared location: { lat, lng, acc }
  const [locating, setLocating] = useState(false);
  const [firstTime, setFirstTime] = useState(false);   // true = this mobile number has never ordered: sharing the location is then required
  const [locMsg, setLocMsg] = useState("");             // friendly note when the location could not be shared
  const [sheet, setSheet] = useState(false);
  const [step, setStep] = useState(1);
  const [paid, setPaid] = useState(false);
  const [orderId, setOrderId] = useState("");
  const [payMobile, setPayMobile] = useState("");
  const [payMode, setPayMode] = useState(saved.payMode === "cod" ? "cod" : "online"); // "online" (GPay/PhonePe QR) or "cod"
  const [homePickup, setHomePickup] = useState("no"); // "yes" = the customer collects the order from home: no delivery charge
  const fieldRefs = useRef({});
  const [done, setDone] = useState(false);
  const [confirming, setConfirming] = useState(false); // "order is being confirmed" overlay
  const [homing, setHoming] = useState(false);          // calm loading screen shown before the home page
  const homeTimer = useRef(null);
  const [menuSel, setMenuSel] = useState(null);       // product chosen from the menu
  const [flashId, setFlashId] = useState(null);        // product card being highlighted
  const flashTimer = useRef(null);
  useEffect(() => () => clearTimeout(flashTimer.current), []);
  // switching language also switches the pre-filled town (only if the customer hasn't typed their own)
  useEffect(() => {
    const defs = [DICT.ta.areaDefault, DICT.en.areaDefault];
    setF(x => (defs.includes(x.area) && x.area !== t("areaDefault") ? { ...x, area: t("areaDefault") } : x));
  }, [lang]);
  const [askClear, setAskClear] = useState(false);      // custom "clear cart?" dialog
  const [waBlocked, setWaBlocked] = useState(false);     // browser blocked the WhatsApp pop-up
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const t = setInterval(tick, 60000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, []);

  // Remember only the customer's delivery details and payment mode for next time (never the cart)
  useEffect(() => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ f, payMode })); } catch (e) {}
  }, [f, payMode]);

  const setQ = (id, q) => setCart(c => ({ ...c, [id]: q }));
  const items = LINES.filter(l => cart[l.id] > 0).map(l => ({ ...l, q: cart[l.id], amt: l.q250 && cart[l.id] === 0.25 ? l.q250 : Math.round(+(l.price * cart[l.id]).toFixed(4)) }));
  const subtotal = items.reduce((s, i) => s + i.amt, 0);
  const deliveryCharge = homePickup !== "yes" && subtotal > 0 && subtotal < FREE_DELIVERY_FROM ? DELIVERY_CHARGE : 0; // no charge for home pickup
  const total = subtotal + deliveryCharge; // payable amount (QR, WhatsApp message and Orders sheet all use this)
  useEffect(() => { if (sheet && items.length === 0) setSheet(false); }, [sheet, items.length]);

  // Floating arrow (bottom right): appears once the first product has scrolled out of view
  const [showTop, setShowTop] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      const first = document.querySelector("#products .item");
      setShowTop(!!first && first.getBoundingClientRect().top < -40);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, [done]);
  const goFirstProduct = () => {
    const first = document.querySelector("#products .item");
    if (first) first.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const [qrUrl, setQrUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [askDate, setAskDate] = useState(false), [dateOk, setDateOk] = useState(""), [dateAgree, setDateAgree] = useState("");   // special delivery date: "are you fine with it?"
  const [weeklyAvailability, setWeeklyAvailability] = useState({});
  // "Close the store" switch + special delivery date (set in the Delivery Planner). The last answer is remembered in this browser, so the
  // right delivery date shows at once while the sheet is still answering (it can take a second or two on a cold start).
  const cachedStore = (() => { try { const c = JSON.parse(localStorage.getItem("kfm_store") || "null"); return c && typeof c === "object" ? c : null; } catch (e) { return null; } })();
  // Admin test mode (open <site>/#test): lets the admin place a test order while the store is closed. The key lives in memory only
  // (lost on refresh), goes to the server only in the order's POST body and is checked there; nothing is stored in the browser.
  const [testKey, setTestKey] = useState("");
  const [testAsk, setTestAsk] = useState(() => /^#\/?test/i.test(window.location.hash));
  const [testInput, setTestInput] = useState("");
  useEffect(() => { const h = () => { if (/^#\/?test/i.test(window.location.hash)) setTestAsk(true); }; window.addEventListener("hashchange", h); return () => window.removeEventListener("hashchange", h); }, []);
  const [store, setStore] = useState(cachedStore || { closed: false, date: "", message: "", deliveryDate: "", deliveryNote: "" });
  const [storeReady, setStoreReady] = useState(!!cachedStore);   // false = we do not yet know the delivery date, so the date is not shown

useEffect(() => {
  if (!ORDER_ENDPOINT) return;

  const callbackName = "kfmAvailability_" + Date.now();
  const script = document.createElement("script");

  window[callbackName] = data => {
    if (data && data.success && Array.isArray(data.products)) {
      const stock = {};

      data.products.forEach(p => {
        stock[p.name] = {
          limit: p.limit,
          remaining: p.remaining
        };
      });

      setWeeklyAvailability(stock);
      if (data.store) {
        const st = { closed: !!data.store.closed, date: String(data.store.date || ""), message: String(data.store.message || ""), deliveryDate: String(data.store.deliveryDate || ""), deliveryNote: String(data.store.deliveryNote || "") };
        setStore(st);
        try { localStorage.setItem("kfm_store", JSON.stringify(st)); } catch (e) { /* private mode */ }
      }
      setStoreReady(true);

      // Remove sold-out products from any saved cart.
      setCart(current => {
        const updated = { ...current };

        PRODUCTS.forEach(p => {
          const item = stock[p.name];

          if (item && item.limit !== null && item.remaining <= 0) {
            if (p.variants) {
              p.variants.forEach(v => updated[v.id] = 0);
            } else {
              updated[p.id] = 0;
            }
          }
        });

        return updated;
      });
    }
  };

  script.src =
    ORDER_ENDPOINT +
    "?callback=" + callbackName +
    "&t=" + Date.now();

  script.async = true;
  script.onerror = () => setStoreReady(true);
  const giveUp = setTimeout(() => setStoreReady(true), 6000);   // never leave the date blank if the sheet does not answer
  document.body.appendChild(script);

  return () => {
    clearTimeout(giveUp);
    delete window[callbackName];
    script.remove();
  };
}, []);
  // Always show the popup from the top when it opens or the step changes
  const panelRef = useRef(null);
  useEffect(() => {
    if (!sheet) return;
    const top = () => { if (panelRef.current) panelRef.current.scrollTop = 0; };
    top();
    const t = setTimeout(top, 60);
    return () => clearTimeout(t);
  }, [sheet, step, loading]);
  useEffect(() => {
    if (!sheet || step !== 2 || !total) return;
    let live = true;
    QRCode.toDataURL(upiLink(total, orderId), { width: 480, margin: 2, errorCorrectionLevel: "M" })
      .then(u => { if (live) setQrUrl(u); })
      .catch(() => { if (live) setQrUrl(""); });
    return () => { live = false; };
  }, [sheet, step, total, orderId]);
  const isoOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  // Special delivery date (a function / event): the store is open but orders go out on a later date, which the owner sets in the Delivery Planner
  const normalSun = nextSunday(now);
  const specialDate = /^\d{4}-\d{2}-\d{2}$/.test(store.deliveryDate) && store.deliveryDate > isoOf(normalSun) ? store.deliveryDate : "";
  const dlvDate = specialDate ? new Date(+specialDate.slice(0, 4), +specialDate.slice(5, 7) - 1, +specialDate.slice(8, 10)) : normalSun;
  const sunISO = isoOf(dlvDate);
  const storeClosed = !testKey && store.closed && !!store.date && sunISO <= store.date; // closed for this delivery date; re-opens once the next delivery date is later
  const closedText = store.message || t("storeClosedMsg");
  const sunStr = dlvDate.toLocaleDateString("ta-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  // the sheet and the WhatsApp message always get the Tamil spelling of the default town, whatever language the customer used
  const areaOut = f.area === DICT.en.areaDefault ? DICT.ta.areaDefault : f.area;
  const sunStrUi = lang === "en" ? dlvDate.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : sunStr;
  const up = k => e => {
    setF({ ...f, [k]: e.target.value });
    if (errs[k]) setErrs(x => { const n = { ...x }; delete n[k]; return n; });
  };
  // Props that mark an input as invalid (red highlight) and let validate() scroll to it
  // Is this mobile number new? Asked once the 10 digits are typed. If the shop cannot be reached the customer is simply not blocked.
  useEffect(() => {
    const m = f.mobile.replace(/\s/g, "");
    if (!/^[6-9]\d{9}$/.test(m)) { setFirstTime(false); return undefined; }
    let known = false; try { known = localStorage.getItem(KNOWN_KEY(m)) === "1"; } catch (e) {}
    if (known || !ORDER_ENDPOINT) { setFirstTime(false); return undefined; }
    const cb = "kfmCust_" + Date.now(), sc = document.createElement("script");
    let alive = true;
    window[cb] = d => { if (alive && d && d.success && d.known === false) setFirstTime(true); else if (alive) setFirstTime(false); };
    sc.src = ORDER_ENDPOINT + "?callback=" + cb + "&customer=" + m + "&t=" + Date.now();
    sc.async = true; sc.onerror = () => { if (alive) setFirstTime(false); };
    const id = setTimeout(() => document.body.appendChild(sc), 350); // wait a moment so a number still being typed is not checked
    return () => { alive = false; clearTimeout(id); delete window[cb]; sc.remove(); };
  }, [f.mobile]);
  // once an order is placed this phone remembers the number as a returning customer
  useEffect(() => {
    const m = f.mobile.replace(/\s/g, "");
    if (done && /^[6-9]\d{9}$/.test(m)) { try { localStorage.setItem(KNOWN_KEY(m), "1"); } catch (e) {} }
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  const locRequired = firstTime && homePickup !== "yes" && !!navigator.geolocation;
  const fld = k => ({ ref: el => { fieldRefs.current[k] = el; }, className: errs[k] ? "invalid" : "", "aria-invalid": !!errs[k] });

  // Optional one-tap location (browser Geolocation API). The order works the same if the customer says no.
  const shareLocation = () => {
    setLocMsg("");
    if (!navigator.geolocation) { setLocMsg(t("geoNo")); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        setLoc({ lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)), acc: Math.round(pos.coords.accuracy || 0) });
        setLocating(false);
      },
      err => {
        setLocating(false);
        setLocMsg(err && err.code === 1
          ? t("geoDenied")
          : t("geoFail"));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const validate = () => {
    const e = {};
    if (!f.name.trim()) e.name = t("errName");
    if (!/^[6-9]\d{9}$/.test(f.mobile.replace(/\s/g, ""))) e.mobile = t("errMobile");
    if (!f.address.trim()) e.address = t("errAddress");
    if (!f.area.trim()) e.area = t("errArea");
    if (!f.landmark.trim()) e.landmark = t("errLandmark");
    if (locRequired && !loc) e.location = t("errLocation");
    if (specialDate && dateAgree !== specialDate) e.dateAgree = t("errDateAgree", { date: sunStrUi });   // must tick the delivery-date box
    setErrs(e);
    const first = FIELD_ORDER.find(k => e[k]);
    if (first) setTimeout(() => {
      const el = fieldRefs.current[first];
      if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); el.focus({ preventScroll: true }); }
    }, 0);
    return !Object.keys(e).length;
  };
  
const stockError = () => {
  const requested = {};

  items.forEach(i => {
    const parent = PRODUCTS.find(p =>
      p.variants
        ? p.variants.some(v => v.id === i.id)
        : p.id === i.id
    );

    const name = parent ? parent.name : i.name;
    requested[name] = (requested[name] || 0) + i.q;
  });

  for (const [name, quantity] of Object.entries(requested)) {
    const stock = weeklyAvailability[name];

    if (
      stock &&
      stock.limit !== null &&
      quantity > stock.remaining
    ) {
      return t("stockErr", { name: nameByTa(name, lang), remaining: stock.remaining, qty: quantity });
    }
  }
  return "";
};

const open = (skipDateAsk) => {
  if (storeClosed) { setOrderError(closedText); return; }
  if (!storeReady) { setOrderError(t("dateChecking")); return; }   // still finding out the delivery date (a second or two)
  if (specialDate && skipDateAsk !== true && dateOk !== specialDate) { setAskDate(true); return; }   // tell the customer about the later delivery date first
  const err = stockError();
  setOrderError(err);
  if (err) return;

  setStep(1);
  setPaid(false);
  setPayMobile("");
  setOrderId(String(Date.now()).slice(-6));
  setSheet(true);
};


  // Silently saves the order the moment the customer moves on (no customer action needed)
  // Silently saves the order with structured product quantities.
  
const postOrder = async (status) => {
  if (!ORDER_ENDPOINT) {
    throw new Error("Order server is not configured.");
  }

  const response = await fetch(ORDER_ENDPOINT, {
    method: "POST",
    mode: "cors",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify({
      ...(testKey ? { testKey } : {}),
      orderId,
      status,
      payMobile: payMode === "cod" ? "" : payMobile,
      payMode,
      homePickup: homePickup === "yes" ? "Yes" : "No",
      time: new Date().toISOString(),
      delivery: sunStr,
      name: f.name,
      mobile: f.mobile,
      alt: f.alt,
      address: f.address,
      area: areaOut,
      landmark: f.landmark,
      lat: loc ? loc.lat : "",
      lng: loc ? loc.lng : "",
      navLink: loc ? navUrl(loc.lat, loc.lng) : "",
      notes: f.notes,
      total,
      deliveryCharge,

      items: [
        ...items.map(i => `${i.name}: ${fmtQty(i, i.q)} – ₹${i.amt}`),
        ...(deliveryCharge ? [`டெலிவரி கட்டணம்: ₹${deliveryCharge}`] : []),
      ].join("\n"),

      itemDetails: items.map(i => {
        const parent = PRODUCTS.find(p =>
          p.variants
            ? p.variants.some(v => v.id === i.id)
            : p.id === i.id
        );

        return {
          id: parent ? parent.id : i.id,
          name: parent ? parent.name : i.name,
          quantity: i.q,
          unit: i.kind === "kg" ? "kg" : "piece"
        };
      })
    })
  });

  const result = await response.json();

  if (!result.success) {
    if (result.error === "store_closed") { setStore({ closed: true, date: String(result.date || ""), message: String(result.message || "") }); throw new Error(result.message || t("storeClosedMsg")); }
    throw new Error(result.error || "Order could not be saved.");
  }

  return result;
};


  // Shows a loading state until the order is saved and the payment QR is ready
  
const next = async () => {
  if (loading || !validate()) return;

  const stockErr = stockError();
  if (stockErr) { setOrderError(stockErr); return; }

  setLoading(true);
  setOrderError("");

  try {
    // No order is saved here: a row is created in the sheet only when the customer presses "ஆர்டர் செய்ய"
    setQrUrl(
      await QRCode.toDataURL(
        upiLink(total, orderId),
        { width: 480, margin: 2, errorCorrectionLevel: "M" }
      )
    );

    setStep(2);
  } catch (e) {
    console.error("Order submission failed:", e);
    setOrderError(e.message || t("errSave"));
  } finally {
    setLoading(false);
  }
};


  const msg = () => [
    `*புதிய முன்பதிவு – ${SHOP}*`,
    `ஆர்டர் எண்: #${orderId}`,
    `டெலிவரி: ${sunStr} (காலை 8 – 10.30)`,
    homePickup === "yes" ? "🏠 *ஹோம் பிக்அப்* – டெலிவரி இல்லை (நேரில் வந்து எடுத்துக்கொள்கிறேன்)" : false, "",
    "*பொருட்கள்*",
    ...items.map(i => `• ${i.name}: ${fmtQty(i, i.q)} – ₹${i.amt}`),
    deliveryCharge ? `• டெலிவரி கட்டணம்: ₹${deliveryCharge}` : false,
    `*மொத்தம்: ₹${total}*`, "",
    "*வாடிக்கையாளர் விவரம்*",
    `பெயர்: ${f.name}`, `மொபைல்: ${f.mobile}`,
    f.alt ? `மாற்று மொபைல்: ${f.alt}` : false,
    `முகவரி: ${f.address}`,
    `அடையாளம்: ${f.landmark}`,
    `ஊரு: ${areaOut}`,
    loc ? `📍 இடம்: ${loc.lat}, ${loc.lng}` : false,
    loc ? `🧭 வழி (Google Maps): ${navUrl(loc.lat, loc.lng)}` : false,
    f.notes ? `குறிப்பு: ${f.notes}` : false, "",
    ...(payMode === "cod"
      ? [`*பணம் செலுத்தும் முறை: கேஷ் ஆன் டெலிவரி* 💵`, `டெலிவரியின் போது செலுத்த வேண்டிய தொகை: ₹${total}`]
      : [`*பணம் செலுத்தப்பட்டது* ✅ (ஜிபே / போன்பே)`, `தொகை: ₹${total}`, `பணம் செலுத்திய மொபைல் எண்: ${payMobile}`])
  ].filter(x => x !== false).join("\n");

  const payOk = /^[6-9]\d{9}$/.test(payMobile.trim());
  // Only possible after the payment is marked done AND a valid 10-digit paying mobile number is entered
 
  const waUrl = () => `https://wa.me/${WA}?text=${encodeURIComponent(msg())}`;

  // ---- After the order is saved: keep a "please wait" overlay up until WhatsApp takes over the screen,
  // ---- then show the confirmation when the customer comes back, and finally return to the home page.
  const HOME_DELAY = 6000;
  const waWatch = useRef({ timer: null, off: null });
  const stopWaWatch = () => {
    clearTimeout(waWatch.current.timer);
    if (waWatch.current.off) waWatch.current.off();
    waWatch.current = { timer: null, off: null };
  };
  const showConfirmation = (blocked = false) => {
    stopWaWatch();
    setWaBlocked(blocked);
    setConfirming(false);
    setLoading(false);
    setSheet(false);
    setDone(true);
    window.scrollTo({ top: 0 });
  };
  const goHome = () => {
    stopWaWatch();
    setDone(false);
    setConfirming(false);
    setCart({});
    setStep(1);
    setPaid(false);
    setPayMobile("");
    setHomePickup("no");
    setWaBlocked(false);
    setLoc(null);       // a new order starts without the previous order's shared location
    setLocMsg("");
    window.scrollTo({ top: 0 });
    // show the loading icon first, then reveal the home page
    setHoming(true);
    clearTimeout(homeTimer.current);
    homeTimer.current = setTimeout(() => setHoming(false), 1400);
  };
  useEffect(() => () => clearTimeout(homeTimer.current), []);

  // Confirmation screen -> home page automatically, but only while the customer is actually looking at it
  useEffect(() => {
    if (!done || waBlocked) return;
    let t;
    const start = () => { clearTimeout(t); t = setTimeout(goHome, HOME_DELAY); };
    const onVis = () => { if (document.visibilityState === "visible") start(); else clearTimeout(t); };
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVis);
    return () => { clearTimeout(t); document.removeEventListener("visibilitychange", onVis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, waBlocked]);

  // Save the order, then hand over to WhatsApp (shared by online payment and COD)
  const completeOrder = async (status, failMsg) => {
    setConfirming(true);
    setLoading(true);
    setOrderError("");
    try {
      await postOrder(status);
    } catch (e) {
      console.error("Order failed:", e);
      setConfirming(false);
      setLoading(false);
      setOrderError(e.message || failMsg);
      return;
    }

    // WhatsApp opening makes this page "hidden"; coming back makes it "visible" again
    let left = false;
    const onVis = () => {
      if (document.visibilityState === "hidden") left = true;
      else if (left) showConfirmation(false);
    };
    document.addEventListener("visibilitychange", onVis);
    waWatch.current = {
      // fallback: if the page never goes to the background, don't keep the customer waiting
      timer: setTimeout(() => { if (!left) showConfirmation(false); }, 8000),
      off: () => document.removeEventListener("visibilitychange", onVis)
    };

    const w = window.open(waUrl(), "_blank");
    if (!w) showConfirmation(true); // popup blocked: show the confirmation with a WhatsApp button instead
  };

  const sendOrder = () => {
    if (!paid || !payOk || loading) return;
    completeOrder("பணம் செலுத்தப்பட்டது", t("errUpdate"));
  };

  // Cash on delivery: no payment step - save the order and open WhatsApp straight away
  const placeCod = () => {
    if (loading || !validate()) return;
    const stockErr = stockError();
    if (stockErr) { setOrderError(stockErr); return; }
    completeOrder(COD_STATUS, t("errSave"));
  };

  const testBoxEl = (testAsk || testKey) ? (
    <div className="testbox" role="note">
              {testKey ? (
                <><b>🧪 Admin test mode</b> – the store can be ordered from even when closed. Test orders are saved with “[TEST ORDER]” in the notes (delete them in the Delivery Planner).
                  <button type="button" className="btn" onClick={() => { setTestKey(""); setTestAsk(false); }}>Exit test mode</button></>
              ) : (
                <form onSubmit={ev => { ev.preventDefault(); if (testInput) { setTestKey(testInput); setTestInput(""); } }}>
                  <b>🧪 Admin test mode</b>
                  <input type="password" autoComplete="off" value={testInput} onChange={ev => setTestInput(ev.target.value)} placeholder="Admin key" aria-label="Admin key" />
                  <button className="btn" type="submit">Start</button>
                </form>
              )}
            </div>
  ) : null;
  if (isDeliveryClosed(now) && !testKey && !done && !confirming) return <ClosedPage extra={testBoxEl} />;

  if (done) return (
    <div className="wrap thanks" style={{ textAlign: "center", paddingTop: 40 }}>
      <div className="thanks-tick" aria-hidden="true">✓</div>
      <h2>{t("thanks", { name: f.name })}</h2>
      <p>{t("orderRecorded")}{waBlocked ? t("thanksBlocked") : ""}{payMode === "cod" ? t("thanksCod") : t("thanksPaid")}</p>
      <p><b>{t("deliveryLbl")}</b> {storeReady ? sunStrUi : "…"}, {t("slot")}</p>
      <div className="cta" style={{ justifyContent: "center" }}>
        <button className="btn" onClick={goHome}>{t("newOrder")}</button>
        <a className="btn wa" href={waUrl()} target="_blank" rel="noreferrer">{t("openWa")}</a>
      </div>
      {!waBlocked && <p style={{ marginTop: 14, fontSize: ".85rem", opacity: .75 }}>{t("returning")}</p>}
    </div>
  );

  const clearCart = () => setAskClear(true);

  // Product menu: scroll so the product sits just below the pinned menu, then highlight it
  const goProduct = (id) => {
    const el = document.getElementById("p-" + id);
    if (!el) return;
    setMenuSel(id);
    // Use the sticky menu's own height + its sticky offset. (Its current bottom is wrong while the page is still
    // at the top: the menu has not stuck yet, so the card used to stop far down and its + / - buttons were off screen.)
    const bar = document.querySelector(".pmenu");
    const stuckAt = bar ? (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight : 0;
    const top = el.getBoundingClientRect().top + window.scrollY - stuckAt - 10;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    clearTimeout(flashTimer.current);
    setFlashId(id);
    flashTimer.current = setTimeout(() => setFlashId(null), 3200);
  };

  return (
    <>
      <div className="wrap herowrap"><div className="herosw"><LangSwitch /></div><div className="herobox"><img src={lang === "en" ? bannerImgEn : bannerImg} width="2110" height="1016" decoding="async" fetchpriority="high" alt={t("heroAlt")} /></div></div>
      {specialDate && !storeClosed && (
        <div className="wrap">
          <div className="datebox" role="note">
            <div className="closed-ic" aria-hidden="true"><img className="siren" src={sirenImg} alt="" /></div>
            <b>{t("dateBannerTitle", { date: sunStrUi })}</b>
            {store.deliveryNote && <p>{store.deliveryNote}</p>}
          </div>
        </div>
      )}
      {storeClosed && (
        <div className="wrap">
          <div className="closedbox" role="alert">
            <div className="closed-ic" aria-hidden="true">🙏</div>
            <b>{t("storeClosedTitle")}</b>
            <p>{closedText}</p>
          </div>
        </div>
      )}
      {testBoxEl && <div className="wrap">{testBoxEl}</div>}
      <div className="wrap">
        <div className="banner">
          <div className="bk">{t("notice")}</div>
          <div className="when">{t("nextDelivery")} <b>{storeReady ? sunStrUi : "…"}</b></div>
        </div>

        <button type="button" className="newpick" onClick={() => goProduct("pickle")} aria-label={t("pickleNewText")}>
          <span className="newtag">{t("newTag")}</span>
          <span className="newrun"><span className="newtrack">{[0, 1].map(i => <span key={i} aria-hidden={i ? "true" : undefined}>🌶️ {t("pickleNewText")} &nbsp;•&nbsp; </span>)}</span></span>
        </button>

        <ReviewBar />

        <ProductMenu
          items={PRODUCTS.map(p => { const st = weeklyAvailability[p.name]; return { id: p.id, name: prodName(p, lang), off: !!(st && st.limit !== null && st.remaining <= 0) }; })}
          selected={menuSel}
          onPick={goProduct}
        />

       <div className="grid" id="products">
         {PRODUCTS.map(p => {
  const photo = photoFor(p.id);
  const stock = weeklyAvailability[p.name];
  const soldOut = stock && stock.limit !== null && stock.remaining <= 0;

  return (
    <div className={`item ${soldOut ? "sold-out" : ""} ${flashId === p.id ? "hl" : ""}`} key={p.id} id={`p-${p.id}`}>
      {p.ribbon && <span className="ribbon" aria-label={prodRibbon(p, lang)}><b>{prodRibbon(p, lang)}</b></span>}
      <div className="pic">
        {photo ? <img src={photo} alt={prodName(p, lang)} loading="lazy" /> : <Art id={p.id} />}
        {soldOut && (
          <div className={"soldout-label" + (lang === "ta" ? " ta" : "")}>
            {t("soldOut")}
          </div>
        )}
      </div>

      <div className="body">
        <h3>{prodName(p, lang)}</h3>
        {p.sub && <small>{prodSub(p, lang)}</small>}

        {p.variants ? p.variants.map(v => (
          <div className="var" key={v.id}>
            <div className="row">
              <span>{varLabel(p, v, lang)}</span>
              <span className="price">{v.mrp > v.price && <s className="mrp" aria-label={`${t("wasPrice")} ₹${v.mrp}`}>₹{v.mrp}</s>}₹{v.price}</span>
            </div>
            <div className="row center">
              <Qty
                line={LINES.find(x => x.id === v.id)}
                q={cart[v.id] || 0}
                set={setQ}
                disabled={soldOut || storeClosed}
              />
            </div>
          </div>
        )) : (
          <>
            <div className="row">
              <span className="price">₹{p.showPrice ?? p.price} / {prodPer(p, lang) || t("perKg")}</span>
            </div>
            <div className="row center">
              <Qty
                line={LINES.find(x => x.id === p.id)}
                q={cart[p.id] || 0}
                set={setQ}
                disabled={soldOut || storeClosed}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
})}
        </div>
        <div className="disc">🛵 <b>{t("discDeliveryHead")}</b> {t("discDelivery", { limit: FREE_DELIVERY_FROM, fee: DELIVERY_CHARGE })}</div>
        <div className="disc">📷 <b>{t("discNoteHead")}</b> {t("discNote")}</div>
      </div>

      <Reviews />

      <footer id="contact" style={{ paddingBottom: items.length ? 200 : undefined }}>
        <div className="foot-notice">
          <p className="fn-text"><b className="fn-red">{t("footBulk1")}</b> <span className="fn-green">{t("footBulk2")}</span></p>
          <span className="fn-badge"><span aria-hidden="true">🛵</span> {t("footDelivery")}</span>
        </div>
        <div className="contact">
          <b>{t("contact")}</b><br />
          <span className="bizname">{BUSINESS.name}</span><br />
          {t("street")}<br /><span className="nw">{t("street2")}</span><br />{t("town")}<br />
          📞 <a href={`tel:+91${BUSINESS.phone}`}>{BUSINESS.phoneShow}</a><br />
          ✉️ <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a>
        </div>
        <nav className="polinks" aria-label={lang === "en" ? "Policies" : "கொள்கைகள்"}>
          {POLICY_LINKS.map(l => <a key={l.id} href={l.hash}>{l[lang === "en" ? "en" : "ta"]}</a>)}
        </nav>
        <small className="copy">© {new Date().getFullYear()} {BUSINESS.name}</small>
      </footer>

      {confirming && (
        <CalmLoader
          icon="📲"
          title={t("waitTitle")}
          sub={t("waitSub")}
          steps={[{ label: t("stepSaved"), state: "done" }, { label: t("stepOpening"), state: "on" }, { label: t("stepConfirm") }]}
          note={t("waitNote")}
        />
      )}

      {homing && !confirming && (
        <CalmLoader
          solid
          title={t("homeTitle")}
          sub={t("homeSub")}
          note={t("homeNote")}
        />
      )}

      {askDate && (
        <div className="calmov dlg" role="alertdialog" aria-modal="true" onClick={() => setAskDate(false)}>
          <div className="calmcard" onClick={e => e.stopPropagation()}>
            <div className="calm-ring static" aria-hidden="true"><span className="calm-core"><img className="siren" src={sirenImg} alt="" /></span></div>
            <h3>{t("dateAskTitle")}</h3>
            <p>{t("dateAskText", { date: sunStrUi })}</p>
            {store.deliveryNote && <p><b>{store.deliveryNote}</b></p>}
            <div className="calm-btns">
              <button className="btn dwait" onClick={() => { setAskDate(false); setCart({}); setDateAgree(""); }}>{t("dateWait")}</button>
              <button className="btn dgo" onClick={() => { setDateOk(specialDate); setAskDate(false); open(true); }}>{t("dateOk")}</button>
            </div>
          </div>
        </div>
      )}
      {askClear && (
        <div className="calmov dlg" role="alertdialog" aria-modal="true" onClick={() => setAskClear(false)}>
          <div className="calmcard" onClick={e => e.stopPropagation()}>
            <div className="calm-ring static" aria-hidden="true"><span className="calm-core">🗑️</span></div>
            <h3>{t("askClearTitle")}</h3>
            <p>{t("askClearText")}</p>
            <div className="calm-btns">
              <button className="btn ghost" onClick={() => setAskClear(false)}>{t("no")}</button>
              <button className="btn" onClick={() => { setCart({}); setAskClear(false); }}>{t("yesRemove")}</button>
            </div>
          </div>
        </div>
      )}

      {!sheet && (
        <div className={`fabs ${items.length > 0 ? "withcart" : ""}`}>
          {showTop && <button className="totop" onClick={goFirstProduct} aria-label={t("toTopAria")} title={t("toTopAria")}>🛍️</button>}
          <a className="fab chat" href={`https://wa.me/${WA}`} target="_blank" rel="noreferrer" aria-label={t("fabChat")} title={t("fabChat")}><span aria-hidden="true">💬</span></a>
        </div>
      )}

      {items.length > 0 && !sheet && (
        <div className="cartbar">
          {orderError && <div className="err calm-alert" role="alert">{orderError}</div>}
          <div><b>{t(items.length === 1 ? "itemsCountOne" : "itemsCount", { n: items.length })}</b><br /><span>{t("total")} ₹{subtotal}</span></div>
          <div className="cb-btns">
            <button className="btn ghost-w" onClick={clearCart}>{t("clearBtn")}</button>
            <button className="btn yel" onClick={open} disabled={storeClosed}>{t("orderNow")}</button>
          </div>
        </div>
      )}

      {sheet && (
        <div className="modal" onClick={() => setSheet(false)}>
          <div className="panel" ref={panelRef} onClick={e => e.stopPropagation()}>
            {loading && !confirming && (
              <CalmLoader icon="💳" title={t("payLoadTitle")} sub={t("payLoadSub")} />
            )}
            <div className="phead">
              <div><small>{t("shop")}</small><b>{step === 1 ? t("sheetDelivery") : t("sheetPay")}</b></div>
              <button className="x" aria-label={t("close")} onClick={() => setSheet(false)}>✕</button>
            </div>
            <div className="steps"><span className="dot on">1</span><i className={step === 2 ? "on" : ""} /><span className={"dot" + (step === 2 ? " on" : "")}>2</span></div>

            {step === 1 ? (
              <>
                <div className="sum">
                  {items.map(i => (
                    <div className="ci" key={i.id}>
                      <div className="ci-row">
                        <div className="ci-pic">{photoFor(i.pid) ? <img src={photoFor(i.pid)} alt={lineName(i, lang)} /> : <Art id={i.pid} />}</div>
                        <div className="ci-body">
                          <div className="l"><span>{lineName(i, lang)}</span><span>₹{i.amt}</span></div>
                          <div className="ci-act">
                            <Qty line={i} q={i.q} set={setQ} />
                            <button className="del" aria-label={t("removeAria")} onClick={() => setQ(i.id, 0)}>{t("removeBtn")}</button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  {deliveryCharge > 0 && <div className="l"><span>{t("itemsValue")}</span><span>₹{subtotal}</span></div>}
                  {deliveryCharge > 0 && <div className="l"><span>{t("deliveryCharge")}</span><span>₹{deliveryCharge}</span></div>}
                  <div className="l t"><span>{t("total")}</span><span>₹{total}</span></div>
                </div>
                {specialDate && (
                  <label className={"dateagree" + (dateAgree === specialDate ? " ok" : "") + (errs.dateAgree ? " bad" : "")} ref={el => { fieldRefs.current.dateAgree = el; }} tabIndex={-1}>
                    <input type="checkbox" checked={dateAgree === specialDate} onChange={e => { setDateAgree(e.target.checked ? specialDate : ""); setErrs(x => ({ ...x, dateAgree: "" })); }} />
                    <span><b><img className="siren sm" src={sirenImg} alt="" /> {t("dateAgreeLbl", { date: sunStrUi })}</b>{store.deliveryNote && <small>{store.deliveryNote}</small>}</span>
                  </label>
                )}
                {errs.dateAgree && <div className="err">{errs.dateAgree}</div>}
                <label>{t("lblName")}</label>
                <input {...fld("name")} value={f.name} onChange={up("name")} placeholder={t("phName")} autoComplete="name" />
                {errs.name && <div className="err">{errs.name}</div>}
                <label>{t("lblMobile")}</label>
                <input {...fld("mobile")} value={f.mobile} onChange={up("mobile")} inputMode="numeric" maxLength={10} placeholder={t("phMobile")} autoComplete="tel" />
                {errs.mobile && <div className="err">{errs.mobile}</div>}
                <label>{t("lblAddress")}</label>
                <input {...fld("address")} value={f.address} onChange={up("address")} placeholder={t("phAddress")} />
                {errs.address && <div className="err">{errs.address}</div>}
                <label>{t("lblArea")}</label>
                <input {...fld("area")} value={f.area} onChange={up("area")} placeholder={t("phArea")} />
                {errs.area && <div className="err">{errs.area}</div>}
                <label>{t("lblLandmark")}</label>
                <input {...fld("landmark")} value={f.landmark} onChange={up("landmark")} placeholder={t("phLandmark")} />
                {errs.landmark && <div className="err">{errs.landmark}</div>}
                <div className={"shareloc" + (loc ? " ok" : "") + (locRequired && !loc ? " req" : "") + (errs.location ? " bad" : "")} ref={el => { fieldRefs.current.location = el; }} tabIndex={-1}>
                  {locRequired && !loc && <div className="sl-req"><b>{t("locRequired")}</b></div>}
                  {loc ? (
                    <>
                      <div className="sl-head"><span className="tick">✓</span><b>{t("locShared")}</b></div>
                      <div className="sl-coords">
                        <div><span>Latitude</span><b>{loc.lat}</b></div>
                        <div><span>Longitude</span><b>{loc.lng}</b></div>
                      </div>
                      <div className="sl-acts">
                        <a className="btn sm" href={navUrl(loc.lat, loc.lng)} target="_blank" rel="noreferrer">{t("viewMap")}</a>
                        <button type="button" className="btn sm ghost" onClick={shareLocation} disabled={locating}>{locating ? t("taking") : t("retake")}</button>
                        <button type="button" className="btn sm ghost" onClick={() => { setLoc(null); setLocMsg(""); }}>{t("locRemove")}</button>
                      </div>
                    </>
                  ) : (
                    <>
                      <button type="button" className="btn sharebtn" onClick={shareLocation} disabled={locating}>
                        {locating ? <><span className="spin" /> {t("locating")}</> : t("shareLoc")}
                      </button>
                      <small className="sl-help">{t("locHelp")}</small>
                    </>
                  )}
                  {errs.location && <div className="err">{errs.location}</div>}
                  {locMsg && <div className="sl-note" role="status">{locMsg}</div>}
                </div>
                {orderError && <div className="err calm-alert" role="alert">{orderError}</div>}
                <details>
                  <summary>{t("moreDetails")}</summary>
                  <label>{t("lblAlt")}</label>
                  <input value={f.alt} onChange={up("alt")} inputMode="numeric" maxLength={10} />
                  <label>{t("lblNotes")}</label>
                  <input value={f.notes} onChange={up("notes")} placeholder={t("phNotes")} />
                </details>
                <label>{t("payMethod")}</label>
                <div className="pmeth" role="radiogroup" aria-label={t("payMethod")}>
                  <label className={payMode === "online" ? "on" : ""}>
                    <input type="radio" name="paymode" value="online" checked={payMode === "online"} onChange={() => setPayMode("online")} />
                    <span>{t("payOptUpi")}</span>
                  </label>
                  <label className={payMode === "cod" ? "on" : ""}>
                    <input type="radio" name="paymode" value="cod" checked={payMode === "cod"} onChange={() => setPayMode("cod")} />
                    <span>{t("payOptCod")}</span>
                  </label>
                </div>
                {payMode === "cod" && <div className="codnote">{t("codNote", { total })}</div>}
                <label className="pickq">{t("pickupQ")}{homePickup === "yes" && <span className="pickhint">{t("pickupNote")}</span>}</label>
                <label className={"pickchk" + (homePickup !== "yes" ? " on" : "")}>
                  <input type="checkbox" checked={homePickup !== "yes"} onChange={e => setHomePickup(e.target.checked ? "no" : "yes")} />
                  <span>{t("deliverChk", { charge: subtotal > 0 && subtotal < FREE_DELIVERY_FROM ? DELIVERY_CHARGE : 0 })}</span>
                </label>
                <button className="btn big" disabled={loading} onClick={payMode === "cod" ? placeCod : next}>{loading ? <><span className="spin" /> {t("loadingBtn")}</> : payMode === "cod" ? t("placeOrder") : t("nextPay")}</button>
              </>
            ) : (
              <>
                <div className="amt" style={{ justifyContent: "center" }}><span>₹{total}</span></div>
                <div className="qrbox">
                  <div className="qrapps"><span className="app"><GPayIcon /><b>{t("gpayName")}</b></span><span className="app"><PhonePeIcon /><b>{t("phonepeName")}</b></span></div>
                  <img className="qr" src={qrUrl || qrImg} alt={t("qrAlt")} />
                </div>
                <div className="pay">
                  <div><span>{t("payeeName")}</span><b>{PAYEE.name}</b></div>
                  <div><span>{t("payeeMobile")}</span><b>{PAYEE.mobile}</b></div>
                  <div><span>{t("orderNo")}</span><b>#{orderId}</b></div>
                </div>
                <label>{t("lblPayMobile")}</label>
                <input className={payMobile && !payOk ? "invalid" : ""} value={payMobile} onChange={e => setPayMobile(e.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="numeric" maxLength={10} placeholder={t("phPayMobile")} />
                {payMobile && !payOk && <div className="err">{t("errMobile")}</div>}
                {orderError && <div className="err calm-alert" role="alert">{orderError}</div>}
                <label className="chk"><input type="checkbox" checked={paid} onChange={e => setPaid(e.target.checked)} /><span>{t("paidChk", { total })}</span></label>
                <div className="cta">
                  <button className="btn wa" disabled={!paid || !payOk} onClick={sendOrder}>{t("sendOrder")}</button>
                  <button className="btn ghost" onClick={() => setStep(1)}>{t("back")}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
