import { useState } from "react";
import "./portal.css";

// Shared by the Delivery Planner and the Analytics page, so both look and behave the same.
const ICONS = {
  refresh: <><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>,
  out: <><path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5" /><path d="M16 8l4 4-4 4M20 12H9" /></>,
};
export const PortalIcon = ({ n }) => <svg className="dp-svg" viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[n]}</svg>;

const LOGO = `${import.meta.env.BASE_URL}favicon.png`;

// Green login screen with the logo, one password field (with show / hide) and a back link.
export function PortalLogin({ subtitle, input, setInput, onSubmit, busy, error, inputId = "portal-key", foot }) {
  const [showPw, setShowPw] = useState(false);
  return (
    <div className="dp-lg" role="presentation">
      <form className="dp-lgcard" onSubmit={onSubmit} aria-labelledby={inputId + "-title"}>
        <div className="dp-lglogo"><img src={LOGO} alt="" /></div>
        <h1 id={inputId + "-title"}>KAYAL FRESH MEAT</h1>
        <p className="dp-lgsub">{subtitle}</p>
        <label htmlFor={inputId}>Password</label>
        <div className="dp-lgfield">
          <span aria-hidden="true">🔒</span>
          <input id={inputId} type={showPw ? "text" : "password"} value={input} onChange={e => setInput(e.target.value)} placeholder="Enter your password" autoComplete="current-password" autoCapitalize="off" autoCorrect="off" spellCheck={false} autoFocus />
          <button type="button" className="dp-lgeye" onClick={() => setShowPw(v => !v)} aria-label={showPw ? "Hide password" : "Show password"} aria-pressed={showPw}>{showPw ? "🙈" : "👁"}</button>
        </div>
        {error && <div className="dp-lgerr" role="alert">⚠ {error}</div>}
        <button className="dp-lgbtn" type="submit" disabled={!input.trim() || busy}>{busy ? "Checking…" : "Login →"}</button>
        <a className="dp-lgback" href="#">← Back to the shop</a>
      </form>
      <small className="dp-lgfoot">{foot || "🥩 Fresh meat · Kayalpatnam · Your password is kept in memory only and is asked again after a refresh."}</small>
    </div>
  );
}

// Green banner: logo, title, welcome line and the main buttons. `buttons` are PortalButton / PortalLink elements.
export function PortalBanner({ title, name, onSignOut, children, below }) {
  return (
    <header className="dp-banner">
      <div className="dp-bn-top">
        <span className="dp-bn-logo"><img src={LOGO} alt="" /></span>
        <div className="dp-bn-titles"><small>KAYAL FRESH MEAT</small><h1>{title}</h1></div>
        <button type="button" className="dp-bn-out" onClick={onSignOut} aria-label="Sign out"><PortalIcon n="out" /><span>Sign out</span></button>
      </div>
      <div className="dp-bn-who">
        <div className="dp-welcome" role="status">👋 Welcome, <b>{name}</b></div>
        {below}
      </div>
      <nav className="dp-bn-actions" aria-label="Shortcuts">{children}</nav>
    </header>
  );
}
export const PortalButton = ({ icon, emoji, label, spin, className = "", ...rest }) => (
  <button type="button" className={"dp-bn-btn " + (spin ? "spin " : "") + className} {...rest}>{icon ? <PortalIcon n={icon} /> : <span aria-hidden="true">{emoji}</span>}<span>{label}</span></button>
);
export const PortalLink = ({ emoji, label, href }) => <a className="dp-bn-btn" href={href}><span aria-hidden="true">{emoji}</span><span>{label}</span></a>;
