// The admin key is held in memory only (never in storage, a URL or the bundle), so it is lost on refresh.
// This tiny module lets the admin pages share it while the person moves between them without reloading.
let key = "";
export const getAdminKey = () => key;
export const setAdminKey = k => { key = k || ""; };
