// Checks for the supporter purchase (task 22, stage D): node scripts/test-supporter.mjs
// Server: /api/supporter with Google's token and Play Developer APIs stubbed
// (a throwaway RSA key stands in for the service account). Client: billing.js
// with the Digital Goods API and PaymentRequest stubbed.
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { register } from "node:module";

// billing.js imports ../supabase.js (Vite-only); give it a stub.
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec.endsWith("/supabase.js") || spec === "../supabase.js") return { url: "data:text/javascript,export const apiHeaders=()=>({Authorization:'Bearer fake.jwt.token'});", shortCircuit: true };
  return next(spec, ctx);
}`));

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const SA = { client_email: "play@test.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }), token_uri: "https://oauth2.googleapis.com/token" };

const state = {};
const reset = (o = {}) => Object.assign(state, { purchase: { purchaseState: 0, acknowledgementState: 0 }, tokenStatus: 200, getStatus: 200, ackStatus: 200, calls: [] }, o);
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
let apiHandler;
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  const h = init.headers || {};
  state.calls.push({ url, method: init.method || "GET", auth: h.Authorization || h.authorization || "", body: init.body });
  if (url.includes("/.well-known/jwks.json")) return new Response("no", { status: 404 });
  if (url.includes("/auth/v1/user")) return json({ id: "user-1" });
  if (url === SA.token_uri) return state.tokenStatus === 200 ? json({ access_token: "g-token", expires_in: 3600 }) : json({}, state.tokenStatus);
  if (url.startsWith("https://androidpublisher.googleapis.com/")) {
    if (url.endsWith(":acknowledge")) return new Response("", { status: state.ackStatus });
    return state.getStatus === 200 ? json(state.purchase) : json({}, state.getStatus);
  }
  if (url === "/api/supporter") { // the client calling our own API: run the real handler
    return new Promise((done) => {
      const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(b) { done(json(b, this.statusCode)); }, end() { done(new Response(null, { status: this.statusCode })); } };
      apiHandler({ method: "POST", headers: { authorization: h.Authorization }, query: {}, url, body: JSON.parse(init.body) }, res);
    });
  }
  throw new Error("unexpected fetch " + url);
};

const mod = await import("../api/supporter.js");
apiHandler = mod.default;
const call = (body, extra = {}) => new Promise((done) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(b) { done({ status: this.statusCode, body: b }); }, end() { done({ status: this.statusCode }); } };
  apiHandler({ method: "POST", headers: { authorization: "Bearer fake.jwt.token" }, query: {}, url: "/api/supporter", body, ...extra }, res);
});
const TOKEN = "tok.abcdefghijklmnop";

let passed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log("ok  -", name); } catch (e) { console.error("FAIL -", name); throw e; } };

// ---- server --------------------------------------------------------------------
await test("no service account secret: 503 not_configured", async () => {
  reset(); delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const r = await call({ productId: "supporter", purchaseToken: TOKEN });
  assert.equal(r.status, 503); assert.equal(r.body.error, "not_configured");
});
process.env.GOOGLE_SERVICE_ACCOUNT_JSON = JSON.stringify(SA);
await test("unknown product and bad token refused before calling Google", async () => {
  reset();
  assert.equal((await call({ productId: "plus", purchaseToken: TOKEN })).status, 400);
  assert.equal((await call({ productId: "supporter", purchaseToken: "x" })).status, 400);
  assert.ok(!state.calls.some((c) => c.url.includes("googleapis.com") || c.url === SA.token_uri));
});
await test("not signed in: 401", async () => {
  reset();
  const r = await call({ productId: "supporter", purchaseToken: TOKEN }, { headers: {} });
  assert.equal(r.status, 401);
});
await test("new purchase: signed JWT exchanged, purchase read, then acknowledged", async () => {
  reset();
  const r = await call({ productId: "supporter", purchaseToken: TOKEN });
  assert.deepEqual(r.body, { ok: true, acknowledged: true });
  const tok = state.calls.find((c) => c.url === SA.token_uri);
  const assertion = new URLSearchParams(tok.body).get("assertion");
  const claims = JSON.parse(Buffer.from(assertion.split(".")[1], "base64url").toString());
  assert.equal(claims.iss, SA.client_email); assert.equal(claims.scope, "https://www.googleapis.com/auth/androidpublisher");
  const get = state.calls.find((c) => c.url.includes("/purchases/products/") && c.method === "GET");
  assert.ok(get.url.includes("/applications/uk.newbroman.spiewnik/purchases/products/supporter/tokens/" + TOKEN));
  assert.equal(get.auth, "Bearer g-token");
  assert.ok(state.calls.some((c) => c.url.endsWith(":acknowledge") && c.method === "POST"));
});
await test("already acknowledged: 200 without acknowledging again", async () => {
  reset({ purchase: { purchaseState: 0, acknowledgementState: 1 } });
  const r = await call({ productId: "supporter", purchaseToken: TOKEN });
  assert.equal(r.status, 200);
  assert.ok(!state.calls.some((c) => c.url.endsWith(":acknowledge")));
});
await test("pending or cancelled purchase: 409, never acknowledged", async () => {
  for (const s of [1, 2]) {
    reset({ purchase: { purchaseState: s, acknowledgementState: 0 } });
    const r = await call({ productId: "supporter", purchaseToken: TOKEN });
    assert.equal(r.status, 409); assert.equal(r.body.state, s);
    assert.ok(!state.calls.some((c) => c.url.endsWith(":acknowledge")));
  }
});
await test("token Play doesn't know: 404; Google errors: 502", async () => {
  reset({ getStatus: 404 }); assert.equal((await call({ productId: "supporter", purchaseToken: TOKEN })).status, 404);
  reset({ getStatus: 500 }); assert.equal((await call({ productId: "supporter", purchaseToken: TOKEN })).status, 502);
  reset({ ackStatus: 500 }); assert.equal((await call({ productId: "supporter", purchaseToken: TOKEN })).status, 502);
});

await test("GET setup check: configured, Google ok, Play access from the dummy-token answer", async () => {
  reset({ getStatus: 400 });
  const r = await new Promise((done) => apiHandler({ method: "GET", headers: {}, query: {}, url: "/api/supporter" }, { setHeader() {}, status(c) { this.c = c; return this; }, json(b) { done({ status: this.c, body: b }); } }));
  assert.deepEqual(r.body, { configured: true, google: "ok", play: "ok" });
});

// ---- client --------------------------------------------------------------------
const dg = { purchases: [], details: [{ itemId: "supporter", title: "Supporter (Śpiewnik – Learn by Song)", description: "Say thanks", price: { currency: "GBP", value: "1.99" } }], showResult: "ok" };
const store = new Map();
globalThis.sessionStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const lstore = new Map();
globalThis.localStorage = { getItem: (k) => lstore.get(k) ?? null, setItem: (k, v) => lstore.set(k, String(v)) };
globalThis.document = { referrer: "android-app://uk.newbroman.spiewnik/" };
Object.defineProperty(globalThis, "navigator", { value: { language: "en-GB" }, configurable: true });
globalThis.window = globalThis;
globalThis.getDigitalGoodsService = async (url) => {
  assert.equal(url, "https://play.google.com/billing");
  return { getDetails: async (ids) => dg.details.filter((d) => ids.includes(d.itemId)), listPurchases: async () => dg.purchases };
};
globalThis.PaymentRequest = class {
  constructor(methods) { this.methods = methods; dg.lastMethods = methods; }
  async show() {
    if (dg.showResult === "cancel") throw Object.assign(new Error("cancelled"), { name: "AbortError" });
    return { details: { purchaseToken: TOKEN }, complete: async (s) => { dg.completed = s; } };
  }
};
const billing = await import("../src/lib/billing.js");

await test("client: details and price come from Play; not owned yet", async () => {
  reset();
  const s = await billing.loadSupporter();
  assert.equal(s.available, true); assert.equal(s.owned, false);
  assert.equal(s.item.price.value, "1.99");
  assert.equal(billing.formatPrice(s.item.price), "£1.99");
  assert.deepEqual(s.check, { reason: "ok" });
  assert.equal(billing.isKnownSupporter(), false);
});
await test("client: Play returns no product → check says no_product", async () => {
  const keep = dg.details; dg.details = [];
  const s = await billing.loadSupporter();
  dg.details = keep;
  assert.equal(s.available, false); assert.equal(s.check.reason, "no_product");
});
await test("client: buying sends sku 'supporter', server acknowledges, sheet completes 'success'", async () => {
  reset(); dg.showResult = "ok";
  assert.equal(await billing.buySupporter(), "done");
  assert.deepEqual(dg.lastMethods, [{ supportedMethods: "https://play.google.com/billing", data: { sku: "supporter" } }]);
  assert.equal(dg.completed, "success");
  assert.ok(state.calls.some((c) => c.url.endsWith(":acknowledge")));
});
await test("client: cancelled sheet → 'cancelled', nothing sent", async () => {
  reset(); dg.showResult = "cancel";
  assert.equal(await billing.buySupporter(), "cancelled");
  assert.ok(!state.calls.some((c) => c.url === "/api/supporter"));
});
await test("client: bought but server can't confirm → 'pending', sheet 'fail'", async () => {
  reset({ getStatus: 500 }); dg.showResult = "ok";
  assert.equal(await billing.buySupporter(), "pending");
  assert.equal(dg.completed, "fail");
});
await test("client: an owned purchase shows as owned and is re-sent for acknowledgement", async () => {
  reset(); dg.purchases = [{ itemId: "supporter", purchaseToken: TOKEN }];
  const s = await billing.loadSupporter();
  assert.equal(s.owned, true);
  assert.equal(billing.isKnownSupporter(), true);
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(state.calls.some((c) => c.url === "/api/supporter"));
});
await test("client: the reasons billing is unavailable (not the app, other package, no Digital Goods)", async () => {
  const fresh = async () => import("../src/lib/billing.js?" + Math.random());
  // local.js is shared, so its session flags stay; set them as each case needs.
  store.set("spiewnik.twa", "0"); globalThis.document = { referrer: "" };
  let b = await fresh(); await b.loadSupporter(); assert.equal(b.billingCheck().reason, "not_twa");
  globalThis.document = { referrer: "android-app://app.spiewnik.twa/" };
  b = await fresh(); await b.loadSupporter(); assert.deepEqual(b.billingCheck(), { reason: "wrong_package", pkg: "app.spiewnik.twa" });
  globalThis.document = { referrer: "android-app://uk.newbroman.spiewnik/" };
  const g = globalThis.getDigitalGoodsService; delete globalThis.getDigitalGoodsService;
  b = await fresh(); const st = await b.loadSupporter(); assert.equal(b.billingCheck().reason, "no_dgapi");
  assert.equal(st.owned, true, "a known supporter still shows as one");
  globalThis.getDigitalGoodsService = g;
});
await test("client in the Kotlin app: Play Billing Library route, version from the user agent", async () => {
  reset();
  const calls = [];
  const appObj = {
    postMessage(json) {
      const { id, m, a } = JSON.parse(json); calls.push(m);
      const v = m === "billingDetails" ? dg.details.filter((d) => a[0].includes(d.itemId))
        : m === "billingPurchases" ? [] : m === "billingBuy" ? { purchaseToken: TOKEN } : null;
      setTimeout(() => appObj.onmessage({ data: JSON.stringify({ id, ok: true, v }) }), 0);
    },
  };
  globalThis.SpiewnikApp = appObj;
  Object.defineProperty(globalThis, "navigator", { value: { language: "en-GB", userAgent: "Mozilla/5.0 wv SpiewnikApp/3 (uk.newbroman.spiewnik; 2.0.0)" }, configurable: true });
  globalThis.document = { referrer: "" }; store.clear();
  const g = globalThis.getDigitalGoodsService; delete globalThis.getDigitalGoodsService;
  const b = await import("../src/lib/billing.js?app");
  const local = await import("../src/lib/local.js");
  const s = await b.loadSupporter();
  assert.equal(s.available, true); assert.equal(s.item.price.value, "1.99"); assert.deepEqual(s.check, { reason: "ok" });
  assert.equal(local.isTWA(), true); assert.equal(local.wrapperVersionCode(), "3");
  assert.equal(await b.buySupporter(), "done");
  assert.deepEqual(calls, ["billingDetails", "billingPurchases", "billingBuy"]);
  assert.ok(state.calls.some((c) => c.url.endsWith(":acknowledge")), "the server acknowledges the app's token");
  delete globalThis.SpiewnikApp; globalThis.getDigitalGoodsService = g;
});
console.log(`\n${passed} passed`);
