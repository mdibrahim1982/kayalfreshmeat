// The admin key is held in memory only (never in storage, a URL or the bundle), so it is lost on refresh.
// This tiny module lets the admin pages share it while the person moves between them without reloading.
// The session id (given by the server at login) is not a password: the server also needs the key. It is kept in memory and, for this
// browser tab only, in sessionStorage, so that after a refresh the same tab can log in again at once instead of waiting.
let key = "", sid = "", who = "";   // who = the name shown in the welcome line (not a secret)
const SK = "kfm_sid";
const readSid = () => { try { return window.sessionStorage.getItem(SK) || ""; } catch (e) { return ""; } };
const writeSid = v => { try { if (v) window.sessionStorage.setItem(SK, v); else window.sessionStorage.removeItem(SK); } catch (e) { /* ignore */ } };
export const getAdminKey = () => key;
export const setAdminKey = k => { key = k || ""; if (!key) { sid = ""; who = ""; writeSid(""); } };
export const getAdminName = () => who;
export const setAdminName = n => { who = n || ""; };
export const getAdminSid = () => sid || readSid();
export const setAdminSid = v => { sid = v || ""; writeSid(sid); };
