// Checks for "Identify a song" (/api/recognize and the AudD key):
// node scripts/test-recognize.mjs. Supabase and AudD are stubbed.
import assert from "node:assert/strict";

const state = {};
const reset = (o = {}) => Object.assign(state, { key: null, audd: { status: "success", result: null }, calls: [], saved: [], used: 0, usageDown: false, charged: 0 }, o);
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  state.calls.push({ url, body: init.body });
  if (url.includes("/.well-known/jwks.json")) return new Response("no", { status: 404 });
  if (url.includes("/auth/v1/user")) return json({ id: "user-1" });
  if (url.includes("/rpc/get_user_key")) return json(JSON.parse(init.body).p_kind === "audd" ? state.key : null);
  if (url.includes("/rpc/set_user_key")) { const b = JSON.parse(init.body); state.saved.push(b); return json(!!b.p_key); }
  if (url.includes("/rest/v1/usage")) {
    if (state.usageDown) return new Response("down", { status: 500 });
    // two monthly rows, to check the lifetime total adds them up
    return json(state.used ? [{ kind: "audd_trial", amount: state.used - 1 }, { kind: "audd_trial", amount: 1 }].filter((r) => r.amount > 0) : []);
  }
  if (url.includes("/rpc/consume_usage")) { state.charged += JSON.parse(init.body).p_amount; return json(state.used + state.charged); }
  if (url === "https://api.audd.io/") return json(state.audd);
  throw new Error("unexpected fetch " + url);
};
process.env.AUDD_API_TOKEN = "SHARED-token"; // the free-trial token (3 uses per user, in total)

const recognize = (await import("../api/recognize.js")).default;
const keys = (await import("../api/keys.js")).default;
const req = (body, auth = "Bearer fake.jwt.token") => ({ method: "POST", headers: auth ? { authorization: auth } : {}, query: {}, url: "/api/x", body });
const call = (handler, r) => new Promise((done) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(b) { done({ status: this.statusCode, body: b }); }, end() { done({ status: this.statusCode }); } };
  handler(r, res);
});
const audio = Buffer.from("clip").toString("base64");
const TOKEN = "0123456789abcdef0123456789abcdef";
const auddCalls = () => state.calls.filter((c) => c.url === "https://api.audd.io/");

let passed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log("ok  -", name); } catch (e) { console.error("FAIL -", name); throw e; } };

await test("not signed in: 401", async () => {
  reset();
  assert.equal((await call(recognize, req({ audio }, ""))).status, 401);
});
await test("no own key, trial used up: 403 own_key_required, AudD not called", async () => {
  reset({ used: 3 });
  const r = await call(recognize, req({ audio }));
  assert.equal(r.status, 403); assert.equal(r.body.error, "own_key_required"); assert.equal(r.body.service, "AudD");
  assert.equal(auddCalls().length, 0);
});
await test("no own key, trial left: shared token used, one use charged", async () => {
  reset({ used: 1, audd: { status: "success", result: { artist: "Band", title: "Song" } } });
  const r = await call(recognize, req({ audio }));
  assert.deepEqual(r.body, { found: true, artist: "Band", title: "Song", trialLeft: 1 });
  assert.equal(auddCalls()[0].body.get("api_token"), "SHARED-token");
  assert.equal(state.charged, 1);
});
await test("trial: usage store down fails closed (503), AudD not called", async () => {
  reset({ usageDown: true });
  assert.equal((await call(recognize, req({ audio }))).status, 503);
  assert.equal(auddCalls().length, 0);
});
await test("trial: AudD error is not charged and not blamed on the user's key", async () => {
  reset({ audd: { status: "error", error: { error_code: 900 } } });
  assert.deepEqual((await call(recognize, req({ audio }))).body, { found: false, error: "audd_error" });
  assert.equal(state.charged, 0);
});
await test("GET status: own key, trial left, trial used up", async () => {
  const get = (r) => ({ ...r, method: "GET", body: undefined });
  reset({ key: TOKEN }); assert.deepEqual((await call(recognize, get(req()))).body, { own: true, trialLeft: 0 });
  reset({ used: 0 }); assert.deepEqual((await call(recognize, get(req()))).body, { own: false, trialLeft: 3 });
  reset({ used: 3 }); assert.deepEqual((await call(recognize, get(req()))).body, { own: false, trialLeft: 0 });
});
await test("recognised: artist and title, sent on the user's token", async () => {
  reset({ key: TOKEN, audd: { status: "success", result: { artist: "Band", title: "Song" } } });
  const r = await call(recognize, req({ audio, mime: "audio/webm" }));
  assert.deepEqual(r.body, { found: true, artist: "Band", title: "Song" });
  assert.equal(auddCalls()[0].body.get("api_token"), TOKEN);
  assert.ok(auddCalls()[0].body.get("file"));
});
await test("no match, and AudD errors", async () => {
  reset({ key: TOKEN });
  assert.deepEqual((await call(recognize, req({ audio }))).body, { found: false });
  reset({ key: TOKEN, audd: { status: "error", error: { error_code: 900 } } });
  assert.deepEqual((await call(recognize, req({ audio }))).body, { found: false, error: "invalid_key" });
});
await test("too large: 413, AudD not called", async () => {
  reset({ key: TOKEN });
  assert.equal((await call(recognize, req({ audio: "A".repeat(1600000) }))).status, 413);
  assert.equal(auddCalls().length, 0);
});
await test("save AudD key: bad token refused, good token saved", async () => {
  reset({ audd: { status: "error", error: { error_code: 900 } } });
  let r = await call(keys, req({ op: "set", service: "audd", key: TOKEN }));
  assert.equal(r.status, 400); assert.equal(state.saved.length, 0);
  reset({ audd: { status: "error", error: { error_code: 700 } } });
  r = await call(keys, req({ op: "set", service: "audd", key: TOKEN }));
  assert.deepEqual(r.body, { ok: true, service: "audd", hasKey: true });
  assert.deepEqual(state.saved, [{ p_kind: "audd", p_key: TOKEN }]);
});
console.log(`\n${passed} passed`);
