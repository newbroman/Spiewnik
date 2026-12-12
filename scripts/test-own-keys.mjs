// Checks for users' own keys (task 22, 12 Dec 2026): node scripts/test-own-keys.mjs
// Stubs fetch for Supabase and OpenAI; no network, no real keys.
import assert from "node:assert/strict";

const state = { ownKey: null, used: 0, lookupFails: false, openaiStatus: 200, openaiBody: "", calls: [] };
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  const auth = (init.headers && (init.headers.Authorization || init.headers.authorization)) || "";
  state.calls.push({ url, auth, body: init.body });
  if (url.includes("/.well-known/jwks.json")) return new Response("no", { status: 404 });
  if (url.includes("/auth/v1/user")) return json({ id: "user-1", email: "t@example.com" });
  if (url.includes("/rpc/get_user_key")) return state.lookupFails ? new Response("missing", { status: 404 }) : json(state.ownKey);
  if (url.includes("/rpc/set_user_key")) { const b = JSON.parse(init.body); return json(!!b.p_key); }
  if (url.includes("/rpc/consume_usage")) { state.used++; return json(state.used); }
  if (url.includes("/rest/v1/usage")) return json(state.used ? [{ kind: "ai", amount: state.used }] : []);
  if (url.startsWith("https://api.openai.com/v1/models")) return new Response("{}", { status: auth === "Bearer sk-good-aaaaaaaaaaaaaaaaaaaa" ? 200 : 401 });
  if (url.startsWith("https://api.openai.com/")) {
    if (state.openaiStatus !== 200) return new Response(state.openaiBody || "err", { status: state.openaiStatus });
    return json({ choices: [{ message: { content: JSON.stringify({ emoji: ["🎵"] }) } }] });
  }
  throw new Error("unexpected fetch " + url);
};
process.env.OPENAI_API_KEY = "sk-shared-key";

const { gateAI, AI_LIMIT } = await import("../api/_aicap.js");
const ai = (await import("../api/ai.js")).default;
const keys = (await import("../api/keys.js")).default;
const { TRIAL_CHARS } = await import("../api/translate.js");

const req = (body, query = {}) => ({ method: "POST", headers: { authorization: "Bearer fake.jwt.token" }, query, url: "/api/x", body });
function call(handler, r) {
  return new Promise((done) => {
    const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(b) { done({ status: this.statusCode, body: b }); }, end() { done({ status: this.statusCode }); } };
    handler(r, res);
  });
}
const reset = (o = {}) => Object.assign(state, { ownKey: null, used: 0, lookupFails: false, openaiStatus: 200, openaiBody: "", calls: [] }, o);

let passed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log("ok  -", name); } catch (e) { console.error("FAIL -", name); throw e; } };

await test("limits are Martin's numbers: 50 AI uses, 15,000 characters", () => {
  assert.equal(AI_LIMIT, 50); assert.equal(TRIAL_CHARS, 15000);
});
await test("own key: allowed, key returned, usage never read", async () => {
  reset({ ownKey: "sk-user-key", used: 999 });
  const g = await gateAI(req({}));
  assert.equal(g.ok, true); assert.equal(g.own, true); assert.equal(g.key, "sk-user-key");
  assert.ok(!state.calls.some((c) => c.url.includes("/rest/v1/usage")));
});
await test("no own key: trial allows the 50th use and refuses the 51st", async () => {
  reset({ used: 49 }); assert.equal((await gateAI(req({}))).ok, true);
  reset({ used: 50 }); assert.equal((await gateAI(req({}))).status, 429);
});
await test("own-key lookup failing falls back to the capped trial", async () => {
  reset({ lookupFails: true, used: 50 }); assert.equal((await gateAI(req({}))).status, 429);
});
await test("ai op with own key: OpenAI gets the user's key, nothing counted", async () => {
  reset({ ownKey: "sk-user-key" });
  const r = await call(ai, req({ lines: ["la la"] }, { op: "illustrate" }));
  assert.equal(r.status, 200);
  const oc = state.calls.filter((c) => c.url.startsWith("https://api.openai.com/"));
  assert.ok(oc.length >= 1 && oc.every((c) => c.auth === "Bearer sk-user-key"));
  assert.equal(state.used, 0);
});
await test("ai op without own key: shared key, one use counted", async () => {
  reset();
  const r = await call(ai, req({ lines: ["la la"] }, { op: "illustrate" }));
  assert.equal(r.status, 200);
  assert.ok(state.calls.filter((c) => c.url.startsWith("https://api.openai.com/")).every((c) => c.auth === "Bearer sk-shared-key"));
  assert.equal(state.used, 1);
});
await test("own key refused by OpenAI: 400 own_key_invalid", async () => {
  reset({ ownKey: "sk-user-key", openaiStatus: 401 });
  const r = await call(ai, req({ lines: ["la"] }, { op: "illustrate" }));
  assert.equal(r.status, 400); assert.equal(r.body.error, "own_key_invalid");
});
await test("own key out of credit: 402 own_key_no_credit", async () => {
  reset({ ownKey: "sk-user-key", openaiStatus: 429, openaiBody: '{"error":{"code":"insufficient_quota"}}' });
  const r = await call(ai, req({ lines: ["la"] }, { op: "illustrate" }));
  assert.equal(r.status, 402); assert.equal(r.body.error, "own_key_no_credit");
});
await test("save key: bad shape refused without calling OpenAI", async () => {
  reset();
  const r = await call(keys, req({ op: "set", service: "openai", key: "hello" }));
  assert.equal(r.status, 400); assert.equal(r.body.error, "invalid_key");
  assert.ok(!state.calls.some((c) => c.url.includes("openai.com")));
});
await test("save key: OpenAI rejects it → 400, nothing saved", async () => {
  reset();
  const r = await call(keys, req({ op: "set", service: "openai", key: "sk-bad-aaaaaaaaaaaaaaaaaaaaaa" }));
  assert.equal(r.status, 400);
  assert.ok(!state.calls.some((c) => c.url.includes("set_user_key")));
});
await test("save key: good key saved as kind openai; empty key removes", async () => {
  reset();
  let r = await call(keys, req({ op: "set", service: "openai", key: "sk-good-aaaaaaaaaaaaaaaaaaaa" }));
  assert.deepEqual(r.body, { ok: true, service: "openai", hasKey: true });
  const saved = state.calls.find((c) => c.url.includes("set_user_key"));
  assert.deepEqual(JSON.parse(saved.body), { p_kind: "openai", p_key: "sk-good-aaaaaaaaaaaaaaaaaaaa" });
  r = await call(keys, req({ op: "set", service: "openai", key: "" }));
  assert.deepEqual(r.body, { ok: true, service: "openai", hasKey: false });
});
await test("unknown service refused", async () => {
  reset();
  const r = await call(keys, req({ op: "set", service: "aws", key: "x" }));
  assert.equal(r.status, 400);
});
await test("GET /api/ai: configured with only the user's own key", async () => {
  const saved = process.env.OPENAI_API_KEY; delete process.env.OPENAI_API_KEY;
  try {
    reset({ ownKey: "sk-user-key" });
    assert.deepEqual((await call(ai, { ...req(), method: "GET" })).body, { configured: true });
    reset();
    assert.deepEqual((await call(ai, { ...req(), method: "GET" })).body, { configured: false });
  } finally { process.env.OPENAI_API_KEY = saved; }
});
console.log(`\n${passed} passed`);
