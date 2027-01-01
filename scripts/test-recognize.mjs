// Checks for "Recognise by the words" (/api/recognize):
// node scripts/test-recognize.mjs. Supabase and OpenAI are stubbed.
import assert from "node:assert/strict";

const state = {};
const reset = (o = {}) => Object.assign(state, { calls: [], openaiKey: null, aiUsed: 0, ownAiUsed: 0, usageDown: false, heard: "", answer: { none: true }, chatFails: false, kinds: [] }, o);
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  state.calls.push({ url, body: init.body, headers: init.headers });
  if (url.includes("/.well-known/jwks.json")) return new Response("no", { status: 404 });
  if (url.includes("/auth/v1/user")) return json({ id: "user-1" });
  if (url.includes("/rpc/get_user_key")) return json(JSON.parse(init.body).p_kind === "openai" ? state.openaiKey : null);
  if (url.includes("/rest/v1/usage")) {
    if (state.usageDown) return new Response("down", { status: 500 });
    assert.ok(url.includes("&month=eq."), "usage is read for this month only");
    const kind = /kind=eq\.([a-z_]+)/.exec(url)[1];
    const amount = { ai: state.aiUsed, ai_own: state.ownAiUsed }[kind] || 0;
    return json(amount ? [{ kind, amount }] : []);
  }
  if (url.includes("/rpc/consume_usage")) { state.kinds.push(JSON.parse(init.body).p_kind); return json(1); }
  if (url === "https://api.openai.com/v1/audio/transcriptions") return json({ text: state.heard });
  if (url === "https://api.openai.com/v1/chat/completions") {
    if (state.chatFails) return new Response("boom", { status: 500 });
    return json({ choices: [{ message: { content: JSON.stringify(state.answer) } }] });
  }
  throw new Error("unexpected fetch " + url);
};
process.env.OPENAI_API_KEY = "SHARED-openai";

const recognize = (await import("../api/recognize.js")).default;
const req = (body, auth = "Bearer fake.jwt.token") => ({ method: "POST", headers: auth ? { authorization: auth } : {}, query: {}, url: "/api/x", body });
const call = (handler, r) => new Promise((done) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(b) { done({ status: this.statusCode, body: b }); }, end() { done({ status: this.statusCode }); } };
  handler(r, res);
});
const audio = Buffer.from("clip").toString("base64");
const get = () => ({ ...req(), method: "GET", body: undefined });
const openaiCalls = (part = "api.openai.com") => state.calls.filter((c) => c.url.includes(part));
const SUNG = { heard: "words that somebody is singing here", answer: { artist: "Band", title: "Song" } };
const WORDS = { found: true, artist: "Band", title: "Song", via: "words" };

let passed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log("ok  -", name); } catch (e) { console.error("FAIL -", name); throw e; } };

await test("not signed in: 401", async () => {
  reset();
  assert.equal((await call(recognize, req({ audio }, ""))).status, 401);
  assert.equal((await call(recognize, { ...get(), headers: {} })).status, 401);
});
await test("words found: one AI unit, language only given to the chat model", async () => {
  reset({ ...SUNG });
  assert.deepEqual((await call(recognize, req({ audio, language: "Polish" }))).body, WORDS);
  assert.equal(openaiCalls("transcriptions")[0].body.get("model"), "gpt-transcribe");
  assert.equal(openaiCalls("transcriptions")[0].body.get("language"), null);
  assert.ok(JSON.parse(openaiCalls("chat")[0].body).messages[1].content.includes("Polish"));
  assert.equal(openaiCalls()[0].headers.Authorization, "Bearer SHARED-openai");
  assert.deepEqual(state.kinds, ["ai"]);
});
await test("model says none: found false", async () => {
  reset({ heard: SUNG.heard });
  assert.deepEqual((await call(recognize, req({ audio }))).body, { found: false, via: "words" });
  assert.deepEqual(state.kinds, ["ai"]);
});
await test("no words heard: found false, chat model not asked", async () => {
  reset({ heard: " \u266a " });
  assert.deepEqual((await call(recognize, req({ audio }))).body, { found: false, via: "words" });
  assert.equal(openaiCalls("chat").length, 0);
});
await test("AI allowance used up and no own key: 403 own_key_required OpenAI, OpenAI not called", async () => {
  reset({ ...SUNG, aiUsed: 50 });
  const r = await call(recognize, req({ audio }));
  assert.equal(r.status, 403); assert.equal(r.body.error, "own_key_required"); assert.equal(r.body.service, "OpenAI");
  assert.equal(openaiCalls().length, 0);
});
await test("own OpenAI key used past the trial, counted as ai_own", async () => {
  reset({ ...SUNG, aiUsed: 50, openaiKey: "OWN-openai" });
  assert.deepEqual((await call(recognize, req({ audio }))).body, WORDS);
  assert.equal(openaiCalls().length, 2);
  assert.ok(openaiCalls().every((c) => c.headers.Authorization === "Bearer OWN-openai"));
  assert.deepEqual(state.kinds, ["ai_own"]);
});
await test("own-key safety ceiling: 429 own_ai_limit", async () => {
  reset({ openaiKey: "OWN-openai", ownAiUsed: 1000 });
  const r = await call(recognize, req({ audio }));
  assert.equal(r.status, 429); assert.equal(r.body.error, "own_ai_limit");
});
await test("usage store down fails closed (503), OpenAI not called", async () => {
  reset({ ...SUNG, usageDown: true });
  assert.equal((await call(recognize, req({ audio }))).status, 503);
  assert.equal(openaiCalls().length, 0);
});
await test("OpenAI failure is not charged", async () => {
  reset({ ...SUNG, chatFails: true });
  assert.deepEqual((await call(recognize, req({ audio }))).body, { found: false, via: "words", error: "unavailable" });
  assert.deepEqual(state.kinds, []);
});
await test("too large: 413; no audio: 400; OpenAI not called", async () => {
  reset();
  assert.equal((await call(recognize, req({ audio: "A".repeat(1600000) }))).status, 413);
  assert.equal((await call(recognize, req({}))).status, 400);
  assert.equal(openaiCalls().length, 0);
});
await test("GET status", async () => {
  reset(); assert.deepEqual((await call(recognize, get())).body, { words: true });
  reset({ aiUsed: 50 }); assert.deepEqual((await call(recognize, get())).body, { words: false });
  reset({ aiUsed: 50, openaiKey: "OWN-openai" }); assert.deepEqual((await call(recognize, get())).body, { words: true });
});
console.log(`\n${passed} passed`);
