// ============================================================================
//  Supporter purchase check (served at /api/supporter)        task 22, stage D
//
//  Martin, 13 Dec 2026: a one-off £1.99 "supporter" in-app product, once per
//  person, enforced by Google Play. Play refunds a one-time purchase that is
//  not ACKNOWLEDGED within 3 days, and the Digital Goods API (v2) cannot
//  acknowledge from the page, so the app sends each new purchase token here:
//  we check it with the Google Play Developer API and acknowledge it. It is
//  never consumed, so Play itself refuses a second purchase and keeps listing
//  it on the user's devices (that listing is the app's record of "supporter";
//  nothing is stored in Supabase). The purchase unlocks nothing.
//
//  CONTRACT — POST, JSON body, Authorization: Bearer <supabase token>
//    { productId: "supporter", purchaseToken: string }
//    -> 200 { ok: true, acknowledged: true }      bought and acknowledged (now or earlier)
//    -> 409 { error: "not_purchased", state }     pending (0 = bought, 1 = cancelled, 2 = pending)
//    -> 400 bad body / unknown product · 401 not signed in
//    -> 404 { error: "unknown_token" }            Play doesn't know this token for our app
//    -> 502 { error: "play_unavailable" }         Google couldn't be reached / refused us
//    -> 503 { error: "not_configured" }           no service account secret yet
//  Calling it again for the same token is safe (already acknowledged → 200).
//
//  GET /api/supporter  (no sign-in; reveals nothing secret) — setup check:
//    -> 200 { configured, google, play }
//       configured  the secret exists
//       google      "ok" | "error" | null   Google accepted the service account
//       play        "ok" | "no_access" | "error" | null   Play lets it read this
//                   app's purchases (checked with a dummy token: "invalid token"
//                   means access works; "insufficient permissions" means not yet)
//
//  SETUP — Cloudflare Pages secret (Martin; the value never goes in the repo,
//  the docs or a chat):
//    GOOGLE_SERVICE_ACCOUNT_JSON   the whole JSON key file of a Google Cloud
//                                  service account that has been invited in
//                                  Play Console (Users and permissions) with
//                                  access to this app's orders.
// ============================================================================

import { SignJWT, importPKCS8 } from "jose";
import { getUser, ALLOW_HEADERS } from "./_auth.js";

export const PACKAGE = "uk.newbroman.spiewnik";
export const PRODUCTS = ["supporter"];
const API = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications";
const SCOPE = "https://www.googleapis.com/auth/androidpublisher";

// ---- Google access token from the service account (cached ~55 min) ---------
let cached = { token: null, exp: 0, email: null };
export async function googleToken() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  let sa;
  try { sa = JSON.parse(raw); } catch { throw Object.assign(new Error("bad service account JSON"), { code: "bad_secret" }); }
  if (cached.token && cached.email === sa.client_email && Date.now() < cached.exp) return cached.token;
  const tokenUri = sa.token_uri || "https://oauth2.googleapis.com/token";
  const key = await importPKCS8(sa.private_key, "RS256");
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT", ...(sa.private_key_id ? { kid: sa.private_key_id } : {}) })
    .setIssuer(sa.client_email).setAudience(tokenUri).setIssuedAt(now).setExpirationTime(now + 3600)
    .sign(key);
  const r = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!r.ok) throw Object.assign(new Error(`Google token error ${r.status}`), { code: "google_auth" });
  const j = await r.json();
  cached = { token: j.access_token, exp: Date.now() + Math.max(60, (j.expires_in || 3600) - 300) * 1000, email: sa.client_email };
  return cached.token;
}

// Setup check for GET: is the secret there, does Google accept it, does Play
// let it read this app's purchases? Uses a dummy token, so nothing real is read.
let statusCache = { at: 0, value: null };
export async function setupStatus() {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return { configured: false, google: null, play: null };
  if (statusCache.value && Date.now() - statusCache.at < 60000) return statusCache.value;
  let token;
  try { token = await googleToken(); } catch { return (statusCache = { at: Date.now(), value: { configured: true, google: "error", play: null } }).value; }
  let play = "error", reason = null;
  try {
    const r = await fetch(`${API}/${PACKAGE}/purchases/products/${PRODUCTS[0]}/tokens/setup-check-not-a-real-token`, { headers: { Authorization: "Bearer " + token } });
    play = r.status === 401 || r.status === 403 ? "no_access" : [400, 404, 410].includes(r.status) ? "ok" : "error";
    // Google's reason code (e.g. permissionDenied, accessNotConfigured), not secret:
    // tells "wait for Play's permissions" apart from "switch the API on".
    if (play !== "ok") {
      const j = await r.json().catch(() => null);
      const e = j && j.error;
      reason = (e && ((e.errors && e.errors[0] && e.errors[0].reason) || e.status)) || String(r.status);
    }
  } catch { play = "error"; }
  return (statusCache = { at: Date.now(), value: { configured: true, google: "ok", play, ...(reason ? { reason: String(reason).slice(0, 60) } : {}) } }).value;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", ALLOW_HEADERS);
  if (req.method === "OPTIONS") return res.status(204).end();
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method === "GET") return res.status(200).json(await setupStatus());
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });

  const user = await getUser(req);
  if (!user) return res.status(401).json({ error: "Unauthorized" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  body = body && typeof body === "object" ? body : {};
  const productId = String(body.productId || "");
  const purchaseToken = String(body.purchaseToken || "");
  if (!PRODUCTS.includes(productId)) return res.status(400).json({ error: "Unknown product." });
  if (!/^[A-Za-z0-9._:-]{10,1000}$/.test(purchaseToken)) return res.status(400).json({ error: "Bad purchase token." });

  let token;
  try { token = await googleToken(); }
  catch (e) { console.log("supporter: google auth failed", e && e.message); return res.status(502).json({ error: "play_unavailable", message: "Couldn't confirm the purchase with Google right now." }); }
  if (!token) return res.status(503).json({ error: "not_configured", message: "Purchase checking isn't set up yet." });

  const url = `${API}/${PACKAGE}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}`;
  try {
    const r = await fetch(url, { headers: { Authorization: "Bearer " + token } });
    if (r.status === 404 || r.status === 410 || r.status === 400) return res.status(404).json({ error: "unknown_token" });
    if (!r.ok) { console.log("supporter: get failed", r.status, (await r.text().catch(() => "")).slice(0, 200)); return res.status(502).json({ error: "play_unavailable", message: "Couldn't confirm the purchase with Google right now." }); }
    const p = await r.json();
    // purchaseState: 0 purchased, 1 cancelled, 2 pending. Only acknowledge a real purchase.
    if (p.purchaseState !== 0) return res.status(409).json({ error: "not_purchased", state: p.purchaseState });
    if (p.acknowledgementState !== 1) {
      const a = await fetch(`${url}:acknowledge`, {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ developerPayload: `user:${user.id}` }),
      });
      if (!a.ok) { console.log("supporter: acknowledge failed", a.status, (await a.text().catch(() => "")).slice(0, 200)); return res.status(502).json({ error: "play_unavailable", message: "Couldn't confirm the purchase with Google right now." }); }
    }
    return res.status(200).json({ ok: true, acknowledged: true });
  } catch (e) {
    console.log("supporter: error", e && e.message);
    return res.status(502).json({ error: "play_unavailable", message: "Couldn't confirm the purchase with Google right now." });
  }
}
