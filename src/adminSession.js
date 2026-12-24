// The admin key is held in memory only (never in storage, a URL or the bundle), so it is lost on refresh.
// This tiny module lets the admin pages share it while the person moves between them without reloading.
// The session id (given by the server at login; a newer login on another device replaces it) is kept the same way.
let key = "", sid = "";
export const getAdminKey = () => key;
export const setAdminKey = k => { key = k || ""; if (!key) sid = ""; };
export const getAdminSid = () => sid;
export const setAdminSid = v => { sid = v || ""; };
