import React, { useEffect, useState } from "react";
import { parsePayHash, upiUrl } from "./payLink.js";
import { BUSINESS } from "./business.js";

// Opened from the WhatsApp payment request (#pay=450_W26122701): tries to open GPay straight away, with a big button as backup.
export default function PayPage() {
  const p = parsePayHash(window.location.hash);
  const [tried, setTried] = useState(false);
  const url = p ? upiUrl(p.amount, p.ref) : "";
  useEffect(() => {
    document.title = "Pay – " + BUSINESS.name;
    if (!url) return undefined;
    const t = setTimeout(() => { setTried(true); window.location.href = url; }, 600);
    return () => clearTimeout(t);
  }, [url]);
  const box = { maxWidth: 420, margin: "0 auto", padding: "40px 20px", textAlign: "center", fontFamily: "Poppins, sans-serif", color: "#23140f" };
  const btn = { display: "block", background: "#14532d", color: "#fff", borderRadius: 14, padding: "16px 20px", fontSize: 20, fontWeight: 700, textDecoration: "none", margin: "22px 0 10px" };
  if (!p) return <div style={box}><h2>{BUSINESS.name}</h2><p>This payment link is not valid. Please call {BUSINESS.phoneShow}.</p></div>;
  return (
    <div style={box}>
      <h2 style={{ color: "#14532d" }}>{BUSINESS.name}</h2>
      <p style={{ marginTop: 18, fontSize: 15 }}>செலுத்த வேண்டிய தொகை · Amount to pay</p>
      <div style={{ fontSize: 48, fontWeight: 800, color: "#c4161c" }}>₹{p.amount.toLocaleString("en-IN")}</div>
      {p.ref && <div style={{ fontSize: 13, opacity: .7 }}>Order {p.ref}</div>}
      <a href={url} style={btn}>📲 ஜிபே / GPay மூலம் செலுத்து · Pay now</a>
      <p style={{ fontSize: 13, opacity: .75 }}>{tried ? "GPay திறக்கவில்லையா? மேலே உள்ள பொத்தானைத் தொடுங்கள். / If GPay did not open, tap the button above." : "GPay திறக்கிறது… / Opening GPay…"}</p>
      <p style={{ fontSize: 13, opacity: .75, marginTop: 18 }}>This works on a phone that has GPay, PhonePe or Paytm. Questions? Call {BUSINESS.phoneShow}.</p>
    </div>
  );
}
