import React, { useEffect, useState } from "react";
import { useI18n, LangSwitch } from "./i18n.jsx";
import { ZONES } from "./zones.js";
import { BUSINESS, POLICY_LINKS } from "./business.js";
import { POLICIES, UPDATED } from "./policyText.js";
import "./styles.css";
import "./policies.css";

const idFromHash = () => {
  const m = /^#policy-?([a-z]*)/i.exec(window.location.hash);
  const id = m && m[1].toLowerCase();
  return POLICIES[id] ? id : "delivery";
};

// Policy pages: <site>/#policy-delivery, #policy-refund, #policy-privacy, #policy-terms
export default function Policies() {
  const { lang, t } = useI18n();
  const [id, setId] = useState(idFromHash());
  useEffect(() => {
    const on = () => { setId(idFromHash()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const L = lang === "en" ? "en" : "ta";
  const doc = POLICIES[id][L];
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => {
    const before = document.title;
    return () => { document.title = before; };   // put the shop's page title back when leaving
  }, []);
  useEffect(() => { document.title = `${doc.title} – ${BUSINESS.name}`; }, [doc.title]);

  return (
    <div className="pol">
      <header className="pol-top">
        <a className="pol-back" href="#" onClick={e => { e.preventDefault(); window.location.hash = ""; }}>← {L === "en" ? "Back to shop" : "கடைக்குத் திரும்ப"}</a>
        <LangSwitch />
      </header>

      <main className="pol-main">
        <div className="pol-biz"><b>{BUSINESS.name}</b></div>
        <nav className="pol-tabs" aria-label="Policies">
          {POLICY_LINKS.map(p => (
            <a key={p.id} href={p.hash} className={p.id === id ? "on" : ""} aria-current={p.id === id ? "page" : undefined}>{p[L]}</a>
          ))}
        </nav>

        <article className="pol-card">
          <h1>{doc.title}</h1>
          <p className="pol-upd">{L === "en" ? "Last updated: " : "கடைசியாகப் புதுப்பிக்கப்பட்டது: "}{UPDATED}</p>
          {doc.sections.map((s, i) => (
            <section key={i}>
              <h2>{s.h}</h2>
              {s.p && s.p.map((x, j) => <p key={j}>{x}</p>)}
              {s.ul && <ul>{s.ul.map((x, j) => <li key={j}>{x}</li>)}</ul>}
              {id === "delivery" && i === 0 && (
                <div className="pol-zones">
                  {ZONES.map(z => (
                    <div key={z.id} className="pol-zone">
                      <b>{L === "en" ? z.id : z.id.replace("Zone", "மண்டலம்")}</b>
                      <span>{z.streets.join(", ")}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
          <section className="pol-contact">
            <h2>{L === "en" ? "Contact us" : "தொடர்புக்கு"}</h2>
            <p><b>{BUSINESS.name}</b><br />{L === "en" ? BUSINESS.addressEn : BUSINESS.addressTa}</p>
            <p>📞 <a href={`tel:+91${BUSINESS.phone}`}>{BUSINESS.phoneShow}</a><br />✉️ <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a></p>
          </section>
        </article>
      </main>
    </div>
  );
}
