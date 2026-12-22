// Checks for the "moved" notice shown only inside the old Play app app.spiewnik.twa
// (src/lib/moved.js): node scripts/test-moved.mjs
import assert from "node:assert/strict";

const store = new Map();
globalThis.sessionStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const UA_CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
Object.defineProperty(globalThis, "navigator", { value: { userAgent: UA_CHROME }, configurable: true, writable: true });
globalThis.window = globalThis;

// A fresh page load: new module instance, given referrer, user agent and app bridge.
async function load({ referrer = "", ua = UA_CHROME, app = false, keepSession = false } = {}) {
  if (!keepSession) store.clear();
  globalThis.document = { referrer, visibilityState: "visible" };
  globalThis.navigator.userAgent = ua;
  if (app) globalThis.SpiewnikApp = { postMessage() {} }; else delete globalThis.SpiewnikApp;
  return import("../src/lib/moved.js?" + Math.random());
}

let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.log("FAIL", name, "\n   ", e.message); }
}

await test("old TWA (android-app://app.spiewnik.twa/) shows the notice", async () => {
  const m = await load({ referrer: "android-app://app.spiewnik.twa/" });
  assert.equal(m.showMovedNotice(), true);
});
await test("old TWA without the trailing slash shows it too", async () => {
  const m = await load({ referrer: "android-app://app.spiewnik.twa" });
  assert.equal(m.showMovedNotice(), true);
});
await test("it stays for the session after in-app navigation (referrer gone)", async () => {
  await load({ referrer: "android-app://app.spiewnik.twa/" });
  const m = await load({ referrer: "", keepSession: true });
  assert.equal(m.showMovedNotice(), true);
});
await test("Not now hides it for the session; a new launch (new tab) shows it again", async () => {
  let m = await load({ referrer: "android-app://app.spiewnik.twa/" });
  m.notNow();
  assert.equal(m.showMovedNotice(), false);
  m = await load({ referrer: "", keepSession: true });
  assert.equal(m.showMovedNotice(), false, "still hidden after navigation in the same session");
  m = await load({ referrer: "android-app://app.spiewnik.twa/" });
  assert.equal(m.showMovedNotice(), true, "back on the next launch");
});
await test("ordinary browser (no referrer, or a web referrer) never shows it", async () => {
  for (const r of ["", "https://www.google.com/", "https://spiewnik-72w.pages.dev/"]) {
    const m = await load({ referrer: r });
    assert.equal(m.showMovedNotice(), false, r || "(none)");
  }
});
await test("new package's TWA builds (android-app://uk.newbroman.spiewnik/) don't show it", async () => {
  const m = await load({ referrer: "android-app://uk.newbroman.spiewnik/" });
  assert.equal(m.showMovedNotice(), false);
});
await test("a look-alike package (app.spiewnik.twa.evil) doesn't count", async () => {
  const m = await load({ referrer: "android-app://app.spiewnik.twa.evil/" });
  assert.equal(m.showMovedNotice(), false);
});
await test("the Kotlin app never shows it, even if a referrer said the old package", async () => {
  let m = await load({ app: true, ua: UA_CHROME + " SpiewnikApp/7 (uk.newbroman.spiewnik; 2.0.3)", referrer: "android-app://app.spiewnik.twa/" });
  assert.equal(m.showMovedNotice(), false);
  m = await load({ ua: UA_CHROME + " SpiewnikApp/7 (uk.newbroman.spiewnik; 2.0.3)", referrer: "android-app://app.spiewnik.twa/" });
  assert.equal(m.showMovedNotice(), false, "the user agent alone rules it out");
});
await test("a later launch by the new package in the same tab clears the old flag", async () => {
  await load({ referrer: "android-app://app.spiewnik.twa/" });
  const m = await load({ referrer: "android-app://uk.newbroman.spiewnik/", keepSession: true });
  assert.equal(m.showMovedNotice(), false);
});
await test("local.js's saved launch package (spiewnik.pkg) is accepted as a second source", async () => {
  store.clear(); store.set("spiewnik.pkg", "app.spiewnik.twa");
  const m = await load({ referrer: "", keepSession: true });
  assert.equal(m.showMovedNotice(), true);
});
await test("Get the new app: market:// first, https Play page if the page is still in view", async () => {
  const m = await load({ referrer: "android-app://app.spiewnik.twa/" });
  const hrefs = [];
  globalThis.location = { set href(v) { hrefs.push(v); } };
  const realTimeout = globalThis.setTimeout; let pending;
  globalThis.setTimeout = (fn) => { pending = fn; return 0; };
  try {
    m.openNewApp();
    assert.deepEqual(hrefs, ["market://details?id=uk.newbroman.spiewnik"]);
    pending();
    assert.deepEqual(hrefs, ["market://details?id=uk.newbroman.spiewnik", "https://play.google.com/store/apps/details?id=uk.newbroman.spiewnik"]);
    hrefs.length = 0; m.openNewApp(); document.visibilityState = "hidden"; pending();
    assert.deepEqual(hrefs, ["market://details?id=uk.newbroman.spiewnik"], "no fallback once the Play Store took over");
  } finally { globalThis.setTimeout = realTimeout; }
});

if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
console.log("\nall moved-notice checks passed");
