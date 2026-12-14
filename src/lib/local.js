import { isNativeApp, nativeInfo } from "./native.js";
// ---- Small localStorage helpers: recently opened songs, editor drafts -------

const RECENT_KEY = "spiewnik.recent.v1";   // { [userId]: [songId, …] } most recent first
const DRAFT_PREFIX = "spiewnik.draft.v1.";  // + songId → editor draft
const SRC_KEY = "spiewnik.lyrsrc.v1";       // { [songId]: provenance } (no DB column for it)

const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export function getRecent(uid) {
  const all = read(RECENT_KEY, {});
  return Array.isArray(all[uid]) ? all[uid] : [];
}
export function pushRecent(uid, id) {
  if (!uid || !id) return;
  const all = read(RECENT_KEY, {});
  const list = (Array.isArray(all[uid]) ? all[uid] : []).filter((x) => x !== id);
  list.unshift(id);
  all[uid] = list.slice(0, 12);
  write(RECENT_KEY, all);
}

export const getDraft = (id) => (id ? read(DRAFT_PREFIX + id, null) : null);
export const setDraft = (id, d) => { if (id) write(DRAFT_PREFIX + id, d); };
export const clearDraft = (id) => { if (id) write(DRAFT_PREFIX + id, null); };

// Where a song's lyrics came from: { kind: "lookup" | "web" | "link" | "paste", url? }
export function getLyricSource(id) { const all = read(SRC_KEY, {}); return all[id] || null; }
export function setLyricSource(id, src) {
  if (!id) return;
  const all = read(SRC_KEY, {});
  if (src) all[id] = src; else delete all[id];
  write(SRC_KEY, all);
}

// The wrapper's version code. From 1.3.1 (code 3) the Play app opens
// /?twa_vc=<code>; read it at load, before App.jsx tidies the URL to "/".
// Older wrappers don't send it, so null means "1.3.0 or older".
(() => {
  try {
    const vc = new URLSearchParams(window.location.search).get("twa_vc");
    if (vc && /^\d{1,6}$/.test(vc)) sessionStorage.setItem("spiewnik.twa_vc", vc);
  } catch {}
})();
export function wrapperVersionCode() {
  const n = nativeInfo(); if (n && n.versionCode) return String(n.versionCode);
  try { return sessionStorage.getItem("spiewnik.twa_vc"); } catch { return null; }
}

// Running as the Play Store app (Trusted Web Activity)? Android passes an
// android-app:// referrer on launch only, so remember it for the session.
export function isTWA() {
  // The Kotlin app (android-native/) counts as the Play app too.
  if (isNativeApp()) { try { localStorage.setItem(APP_SEEN, "1"); } catch {} return true; }
  try {
    if (document.referrer.startsWith("android-app://")) {
      sessionStorage.setItem("spiewnik.twa", "1");
      const pkg = document.referrer.slice("android-app://".length).split("/")[0];
      if (pkg) sessionStorage.setItem("spiewnik.pkg", pkg);
      return true;
    }
    return sessionStorage.getItem("spiewnik.twa") === "1";
  } catch { return false; }
}

// Which Play package launched us (old app.spiewnik.twa or new
// uk.newbroman.spiewnik). Defaults to the new one.
// The package from the launch referrer, or null if none was seen.
export function launchPackage() {
  try { isTWA(); return sessionStorage.getItem("spiewnik.pkg"); } catch { return null; }
}
export function playPackage() {
  const n = nativeInfo(); if (n && n.pkg) return n.pkg;
  try { isTWA(); return sessionStorage.getItem("spiewnik.pkg") || "uk.newbroman.spiewnik"; }
  catch { return "uk.newbroman.spiewnik"; }
}
