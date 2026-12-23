// ============================================================================
//  "We've moved" notice for the OLD Play app `app.spiewnik.twa` (Martin, 21 Dec
//  2026). That app is a Bubblewrap TWA on the old account and cannot update
//  into the new app `uk.newbroman.spiewnik`, so its users are told on the page
//  it loads, with no Play update.
//
//  How the page knows it is inside the old app: Chrome (and the other TWA
//  browsers) give the first page a TWA opens the referrer
//  "android-app://<package>/". The old app's start URL is plain "/" (the web
//  manifest's start_url since 23 Nov; it never had a query marker), so the
//  referrer is the only sign. It is there on launch only, not after in-app
//  navigation, so it is remembered in sessionStorage for this tab.
//
//  It can't show anywhere else:
//  - the new Kotlin app loads the site in its own WebView with loadUrl(), which
//    sends no referrer, and it is ruled out first anyway (window.SpiewnikApp /
//    the "SpiewnikApp/" user agent);
//  - the 1.x TWA builds of the new package send android-app://uk.newbroman.spiewnik/;
//  - an ordinary browser tab never has an android-app:// referrer, and a web
//    page cannot set one (document.referrer is read-only and comes from the
//    browser), so the web is unaffected.
// ============================================================================

import { isNativeApp } from "./native.js";

export const OLD_PKG = "app.spiewnik.twa";
export const NEW_PKG = "uk.newbroman.spiewnik";
export const MARKET_URL = "market://details?id=" + NEW_PKG;
export const PLAY_URL = "https://play.google.com/store/apps/details?id=" + NEW_PKG;

const OLD_KEY = "spiewnik.oldapp";          // "1" = this tab was opened by the old app
const NOT_NOW_KEY = "spiewnik.oldapp.notnow"; // "1" = "Not now" pressed in this tab

const ss = {
  get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} },
};

const inNewApp = () =>
  isNativeApp() || /SpiewnikApp\//.test((typeof navigator !== "undefined" && navigator.userAgent) || "");

// The package in an android-app:// referrer, or null.
export function referrerPackage(ref) {
  const m = /^android-app:\/\/([^/?#]+)/.exec(ref || "");
  return m ? m[1] : null;
}

// Run once at load (main.jsx imports this module before anything else
// renders), so the referrer is read before any in-app navigation.
export function detectOldApp() {
  if (inNewApp()) return false;
  let ref = "";
  try { ref = document.referrer || ""; } catch {}
  const pkg = referrerPackage(ref);
  if (pkg === OLD_PKG) ss.set(OLD_KEY, "1");
  else if (pkg) ss.set(OLD_KEY, "0");  // launched by another app (the new package): never
  return ss.get(OLD_KEY) === "1";
}

export function isOldApp() {
  if (inNewApp()) return false;
  // local.js isTWA() also keeps the launch package; accept it as a second source.
  return ss.get(OLD_KEY) === "1" || (ss.get(OLD_KEY) == null && ss.get("spiewnik.pkg") === OLD_PKG);
}

// Show the notice? Inside the old app, unless "Not now" was pressed in this
// session. A new launch of the app is a new tab, so it comes back then.
export function showMovedNotice() { return isOldApp() && ss.get(NOT_NOW_KEY) !== "1"; }
export function notNow() { ss.set(NOT_NOW_KEY, "1"); }

// Open the new app's Play page: the Play Store app through market://, and the
// https page if nothing took the market:// link (the page is still in view).
export function openNewApp() { openStore(MARKET_URL, PLAY_URL); }

// Also used by "Identify with Shazam" (lib/shazamShare.js names the addresses).
export function openStore(marketUrl, webUrl) {
  try { window.location.href = marketUrl; } catch {}
  setTimeout(() => {
    try { if (document.visibilityState === "visible") window.location.href = webUrl; } catch {}
  }, 2000);
}

detectOldApp();
