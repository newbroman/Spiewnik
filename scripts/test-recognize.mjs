// Checks for "Identify a song" (/api/recognize and the AudD key):
// node scripts/test-recognize.mjs. Supabase, AudD and OpenAI are stubbed.
import assert from "node:assert/strict";

const state = {};
const reset = (o = {}) => Object.assign(state, { key: null, audd: { status: "success", result: null }, calls: [], saved: [], used: 0, usageDown: false, charged: 0, openaiKey: null, aiUsed: 0, ownAiUsed: 0, heard: "", answer: { none: true }, chatFails: false, kinds: [] }, o);
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  state.calls.push({ url, body: init.body });
  if (url.includes("/.well-known/jwks.json")) return new Response("no", { status: 404 });
  if (url.includes("/auth/v1/user")) return json({ id: "user-1" });
  if (url.includes("/rpc/get_user_key")) return json({ audd: state.key, openai: state.openaiKey }[JSON.parse(init.body).p_kind] ?? null);
  if (url.includes("/rpc/set_user_key")) { const b = JSON.parse(init.body); state.saved.push(b); return json(!!b.p_key); }
  if (url.includes("/rest/v1/usage")) {
    if (state.usageDown) return new Response("down", { status: 500 });
    assert.ok(url.includes("&month=eq."), "usage is read for this month only");
    const kind = /kind=eq\.([a-z_]+)/.exec(url)[1];
    const amount = { audd_trial: state.used, ai: state.aiUsed, ai_own: state.ownAiUsed }[kind] || 0;
    return json(amount ? [{ kind, amount }] : []);
  }
  if (url.includes("/rpc/consume_usage")) {
    const b = JSON.parse(init.body);
    state.kinds.push(b.p_kind);
    if (b.p_kind === "audd_trial") state.charged += b.p_amount;
    return json(1);
  }
  if (url === "https://api.openai.com/v1/audio/transcriptions") return json({ text: state.heard });
  if (url === "https://api.openai.com/v1/chat/completions") {
    if (state.chatFails) return new Response("boom", { status: 500 });
    return json({ choices: [{ message: { content: JSON.stringify(state.answer) } }] });
  }
  if (url === "https://api.audd.io/") return json(state.audd);
  throw new Error("unexpected fetch " + url);
};
process.env.AUDD_API_TOKEN = "SHARED-token"; // the shared token (10 uses per user per month)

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
await test("no own key, 10 used this month: 403 own_key_required, AudD not called", async () => {
  reset({ used: 10 });
  const r = await call(recognize, req({ audio }));
  assert.equal(r.status, 403); assert.equal(r.body.error, "own_key_required"); assert.equal(r.body.service, "AudD");
  assert.equal(auddCalls().length, 0);
});
await test("no own key, trial left: shared token used, one use charged", async () => {
  reset({ used: 8, audd: { status: "success", result: { artist: "Band", title: "Song" } } });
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
  reset({ key: TOKEN }); assert.deepEqual((await call(recognize, get(req()))).body, { own: true, trialLeft: 0, words: false });
  reset({ used: 0 }); assert.deepEqual((await call(recognize, get(req()))).body, { own: false, trialLeft: 10, words: false });
  reset({ used: 10 }); assert.deepEqual((await call(recognize, get(req()))).body, { own: false, trialLeft: 0, words: false });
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
// ---- by the words (Whisper + chat model) ------------------------------------
process.env.OPENAI_API_KEY = "SHARED-openai";
const openaiCalls = (part = "api.openai.com") => state.calls.filter((c) => c.url.includes(part));
const SUNG = { heard: "words that somebody is singing here", answer: { artist: "Band", title: "Song" } };
const WORDS = { found: true, artist: "Band", title: "Song", via: "words" };

await test("words: AudD no match, then found by the words; both allowances charged once", async () => {
  reset({ ...SUNG });
  assert.deepEqual((await call(recognize, req({ audio, language: "Polish" }))).body, WORDS);
  assert.equal(auddCalls().length, 1);
  assert.equal(openaiCalls("transcriptions")[0].body.get("model"), "whisper-1");
  assert.ok(JSON.parse(openaiCalls("chat")[0].body).messages[1].content.includes("Polish"));
  assert.deepEqual(state.kinds, ["audd_trial", "ai"]);
});
await test("words: AudD found it, OpenAI not called", async () => {
  reset({ audd: { status: "success", result: { artist: "A", title: "T" } } });
  await call(recognize, req({ audio }));
  assert.equal(openaiCalls().length, 0);
});
await test("words: AudD allowance used up, AI room: words only, AudD not called", async () => {
  reset({ ...SUNG, used: 10 });
  assert.deepEqual((await call(recognize, req({ audio }))).body, WORDS);
  assert.equal(auddCalls().length, 0);
  assert.deepEqual(state.kinds, ["ai"]);
  const get = { ...req(), method: "GET", body: undefined };
  assert.deepEqual((await call(recognize, get)).body, { own: false, trialLeft: 0, words: true });
});
await test("words: no shared AudD token, or AudD error: falls back", async () => {
  delete process.env.AUDD_API_TOKEN;
  reset({ ...SUNG });
  assert.deepEqual((await call(recognize, req({ audio }))).body, WORDS);
  assert.equal(auddCalls().length, 0);
  process.env.AUDD_API_TOKEN = "SHARED-token";
  reset({ ...SUNG, audd: { status: "error", error: { error_code: 500 } } });
  assert.deepEqual((await call(recognize, req({ audio }))).body, WORDS);
});
await test("words: AI allowance also used up: 403 own_key_required AudD, OpenAI not called", async () => {
  reset({ ...SUNG, used: 10, aiUsed: 50 });
  const r = await call(recognize, req({ audio }));
  assert.equal(r.status, 403); assert.equal(r.body.error, "own_key_required"); assert.equal(r.body.service, "AudD");
  assert.equal(openaiCalls().length, 0);
});
await test("words: AI used up but AudD asked: AudD's answer as before", async () => {
  reset({ ...SUNG, aiUsed: 50 });
  assert.deepEqual((await call(recognize, req({ audio }))).body, { found: false, trialLeft: 9 });
  assert.equal(openaiCalls().length, 0);
});
await test("words: model says none: found false", async () => {
  reset({ heard: SUNG.heard, used: 10 });
  assert.deepEqual((await call(recognize, req({ audio }))).body, { found: false, via: "words" });
  assert.deepEqual(state.kinds, ["ai"]);
});
await test("words: nothing sung: found false, chat model not asked", async () => {
  reset({ heard: " ♪ ", used: 10 });
  assert.deepEqual((await call(recognize, req({ audio }))).body, { found: false, via: "words" });
  assert.equal(openaiCalls("chat").length, 0);
});
await test("words: own OpenAI key used, counted as ai_own, even past the trial", async () => {
  reset({ ...SUNG, used: 10, aiUsed: 50, openaiKey: "OWN-openai" });
  assert.deepEqual((await call(recognize, req({ audio }))).body, WORDS);
  assert.equal(openaiCalls().length, 2);
  assert.deepEqual(state.kinds, ["ai_own"]);
});
await test("words: OpenAI failure is not charged", async () => {
  reset({ ...SUNG, used: 10, chatFails: true });
  assert.deepEqual((await call(recognize, req({ audio }))).body, { found: false, via: "words", error: "unavailable" });
  assert.deepEqual(state.kinds, []);
});
await test("words: a refused own AudD key is still reported when the words fail too", async () => {
  reset({ key: TOKEN, heard: SUNG.heard, audd: { status: "error", error: { error_code: 900 } } });
  assert.deepEqual((await call(recognize, req({ audio }))).body, { found: false, via: "words", error: "invalid_key" });
});
console.log(`\n${passed} passed`);
