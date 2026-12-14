import { apiHeaders } from "../supabase.js";
import { isTWA, playPackage, launchPackage } from "./local.js";
import { isNativeApp, nativeCall } from "./native.js";

// Inside the Kotlin app the Play Billing Library stands in for the Digital
// Goods API: the same three calls, answered by the app (android-native/
// Billing.kt). The purchase token it returns is the one /api/supporter checks.
const nativeService = {
  native: true,
  getDetails: (ids) => nativeCall("billingDetails", ids),
  listPurchases: () => nativeCall("billingPurchases"),
  buy: (sku) => nativeCall("billingBuy", sku),
};

// ---- Google Play Billing inside the Play app (task 22, stage D) -------------
// The one-off "supporter" product (Martin, 13 Dec 2026: £1.99, once per person,
// enforced by Play). Only offered inside the Play app uk.newbroman.spiewnik,
// through Chrome's Digital Goods API (wrapper 1.3.0+ has Play Billing on).
// Name, price and description are always READ FROM PLAY, never written here.
// A purchase is never consumed: the server acknowledges it (/api/supporter),
// so Play refuses a second one and keeps listing it; listPurchases() is the
// record of "this person is a supporter". Nothing is stored in Supabase.

export const PLAY_BILLING = "https://play.google.com/billing";
export const SUPPORTER = "supporter";
const PKG = "uk.newbroman.spiewnik";

let svcPromise = null;
// Why billing is or isn't available, for the status line in Settings:
//   { reason: "ok" | "not_twa" | "wrong_package" | "no_dgapi" | "service_failed", pkg?, detail? }
let svcStatus = null;
export function billingCheck() { return svcStatus; }

// The Digital Goods service, or null outside the Play app / on an old wrapper.
export function billingService() {
  if (svcPromise) return svcPromise;
  svcPromise = (async () => {
    if (isNativeApp()) {
      if (playPackage() !== PKG) { svcStatus = { reason: "wrong_package", pkg: playPackage() }; return null; }
      svcStatus = { reason: "ok" };
      return nativeService;
    }
    if (!isTWA()) { svcStatus = { reason: "not_twa" }; return null; }
    if (playPackage() !== PKG) { svcStatus = { reason: "wrong_package", pkg: launchPackage() || playPackage() }; return null; }
    if (!("getDigitalGoodsService" in window)) { svcStatus = { reason: "no_dgapi" }; return null; }
    try {
      const svc = await window.getDigitalGoodsService(PLAY_BILLING);
      if (!svc) { svcStatus = { reason: "service_failed", detail: "no service returned" }; return null; }
      svcStatus = { reason: "ok" };
      return svc;
    } catch (e) {
      svcStatus = { reason: "service_failed", detail: (e && (e.name + (e.message ? ": " + e.message : ""))) || "error" };
      return null;
    }
  })();
  return svcPromise;
}

// Remembered on this device once Play lists the purchase, so the supporter
// badge also shows when billing can't be reached (e.g. offline).
const SUPPORTER_SEEN = "spiewnik.supporter";
export function isKnownSupporter() { try { return localStorage.getItem(SUPPORTER_SEEN) === "1"; } catch { return false; } }
function markSupporter() { try { localStorage.setItem(SUPPORTER_SEEN, "1"); } catch {} }

// Format Play's price in the user's own locale, e.g. "£1.99".
export function formatPrice(price) {
  if (!price || price.value == null) return "";
  try { return new Intl.NumberFormat(navigator.language, { style: "currency", currency: price.currency }).format(Number(price.value)); }
  catch { return `${price.value} ${price.currency || ""}`.trim(); }
}

// Ask the server to check and acknowledge a purchase token. Safe to repeat.
// Resolves to { ok:true } or { ok:false, error, status }.
export async function confirmPurchase(purchaseToken, productId = SUPPORTER) {
  try {
    const r = await fetch("/api/supporter", {
      method: "POST", headers: { "Content-Type": "application/json", ...apiHeaders() },
      body: JSON.stringify({ productId, purchaseToken }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) return { ok: true };
    return { ok: false, error: j.error || "HTTP " + r.status, status: r.status };
  } catch (e) { return { ok: false, error: e.message || "network", status: 0 }; }
}

// What the supporter screen needs: { available, item, owned, check }.
//   check     — billingCheck() plus "no_product" / "details_failed" when the
//               service works but Play doesn't return the product
//   available — false outside the Play app (show nothing)
//   item      — Play's details { itemId, title, description, price } or null
//   owned     — the user already supports (Play lists the purchase)
// Any purchase listed but perhaps not yet acknowledged (e.g. the app was
// closed or offline right after buying) is sent to the server again, so Play
// doesn't refund it after 3 days.
export async function loadSupporter() {
  const svc = await billingService();
  if (!svc) return { available: false, item: null, owned: isKnownSupporter(), check: billingCheck() };
  let item = null, owned = false, check = { reason: "ok" };
  try {
    [item] = await svc.getDetails([SUPPORTER]);
    if (!item) check = { reason: "no_product" };
  } catch (e) {
    item = null;
    check = { reason: "details_failed", detail: (e && (e.name + (e.message ? ": " + e.message : ""))) || "error" };
  }
  try {
    const purchases = await svc.listPurchases();
    const mine = (purchases || []).filter((p) => p.itemId === SUPPORTER);
    owned = mine.length > 0;
    if (owned) markSupporter();
    mine.forEach((p) => { confirmPurchase(p.purchaseToken).catch(() => {}); });
  } catch { /* leave owned false */ }
  return { available: !!item || owned, item: item || null, owned, check };
}

// Run Play's purchase sheet. Resolves to "done" | "cancelled" | "pending" | "error".
export async function buySupporter() {
  const svc = await billingService();
  if (!svc) return "error";
  if (svc.native) {
    let r;
    try { r = await svc.buy(SUPPORTER); }
    catch (e) { return e && e.name === "AbortError" ? "cancelled" : "error"; }
    if (r && r.pending) return "pending";
    if (!r || !r.purchaseToken) { markSupporter(); return "done"; }   // already owned: Play said so
    const res = await confirmPurchase(r.purchaseToken);
    if (res.ok) { markSupporter(); return "done"; }
    return "pending";                               // loadSupporter() sends it again later
  }
  let response;
  try {
    const request = new PaymentRequest(
      [{ supportedMethods: PLAY_BILLING, data: { sku: SUPPORTER } }],
      // Required by the Payment Request API, ignored by Play (Play shows its own price).
      { total: { label: "Total", amount: { currency: "GBP", value: "0" } } },
    );
    response = await request.show();
  } catch (e) {
    return e && e.name === "AbortError" ? "cancelled" : "error";
  }
  const token = response && response.details && response.details.purchaseToken;
  const res = token ? await confirmPurchase(token) : { ok: false, status: 0 };
  try { await response.complete(res.ok ? "success" : "fail"); } catch { /* sheet already gone */ }
  if (res.ok) { markSupporter(); return "done"; }
  // Bought but not confirmed yet (pending payment, or our server unreachable):
  // loadSupporter() retries the next time the app opens.
  return res.status === 409 || token ? "pending" : "error";
}
