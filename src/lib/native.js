// ============================================================================
//  The Śpiewnik Android app (task 23, option 2; Martin 14 Dec 2026): a Kotlin
//  app with its own WebView showing this site (android-native/). This file is
//  the page's side of it.
//
//  The app gives the page `window.SpiewnikApp` through Android's web-message
//  listener, and ONLY to this site's own pages in the top frame: embedded
//  players (YouTube, Spotify, Deezer, Apple Music) never see it. The page
//  sends { id, m, a } with SpiewnikApp.postMessage; the app answers
//  { id, ok, v | err } through SpiewnikApp.onmessage.
//
//  The app also adds "SpiewnikApp/<versionCode> (<package>; <versionName>)"
//  to its user agent, so the version is known at once, without a round trip.
//
//  In a browser or the old TWA wrapper none of this exists and every helper
//  here says "no", so the website behaves exactly as before.
// ============================================================================

const app = () => {
  const a = typeof window !== "undefined" && window.SpiewnikApp;
  return a && typeof a.postMessage === "function" ? a : null;
};

export function isNativeApp() { return !!app(); }

// { versionCode, pkg, versionName } from the user agent, or null.
export function nativeInfo() {
  if (!app()) return null;
  const m = /SpiewnikApp\/(\d+) \(([^;)]+); ([^)]+)\)/.exec((typeof navigator !== "undefined" && navigator.userAgent) || "");
  return m ? { versionCode: Number(m[1]), pkg: m[2], versionName: m[3] } : { versionCode: null, pkg: null, versionName: null };
}

const waiting = new Map();
let nextId = 1, listening = false;
function listen(a) {
  if (listening) return; listening = true;
  a.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    const w = m && waiting.get(m.id); if (!w) return;
    if (m.ev) { w.onEvent?.(m.ev); return; }
    waiting.delete(m.id);
    if (m.ok) w.resolve(m.v); else w.reject(Object.assign(new Error(m.err || "error"), { name: m.err || "Error" }));
  };
}

// Ask the app to do something: resolves with its value, rejects with its error.
export const nativeCall = (m, ...a) => nativeAsk(m, a);
// The same, for a call that also reports on its way: onEvent gets each step's name.
export function nativeAsk(m, a, onEvent) {
  const x = app();
  if (!x) return Promise.reject(Object.assign(new Error("not in the app"), { name: "NotSupportedError" }));
  listen(x);
  const id = String(nextId++);
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject, onEvent });
    try { x.postMessage(JSON.stringify({ id, m, a })); }
    catch (e) { waiting.delete(id); reject(e); }
  });
}

// Open a page outside the app (a browser tab over the app).
export function openOutside(url) {
  if (!app()) return false;
  nativeCall("openExternal", url).catch(() => {});
  return true;
}

// What a WebView lacks and the app supplies: printing and the share sheet.
// Installed once, at start-up (main.jsx), and only inside the app.
export function installNativeShims() {
  if (!app()) return;
  window.print = () => { nativeCall("print", document.title || "Śpiewnik").catch(() => {}); };
  try {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: (d = {}) => nativeCall("share", d.title || "", d.text || "", d.url || "").then(() => undefined),
    });
  } catch {}
}
