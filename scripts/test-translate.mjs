// Falling back when DeepL fails (1 Jan 2027): node scripts/test-translate.mjs
// Stubs fetch for Supabase, DeepL, Google and OpenAI; no network, no real keys.
import assert from "node:assert/strict";

const fresh = () => ({ deeplKey: null, openaiKey: null, trial: 0, title: 0, aiOwn: 0, usageFails: false, deepl: 200, google: 200, openai: 200, newModel: 200, drop: false, calls: [], charged: [] });
let S = fresh();
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  const auth = (init.headers && init.headers.Authorization) || "";
  if (url.includes("/.well-known/jwks.json")) return new Response("no", { status: 404 });
  if (url.includes("/auth/v1/user")) return json({ id: "user-1" });
  if (url.includes("/rpc/get_deepl_key")) return json(S.deeplKey);
  if (url.includes("/rpc/get_user_key")) return json(S.openaiKey);
  if (url.includes("/rpc/consume_usage")) { const b = JSON.parse(init.body); S.charged.push([b.p_kind, b.p_amount]); return json(b.p_amount); }
  if (url.includes("/rest/v1/usage")) return S.usageFails ? new Response("down", { status: 500 }) : json([{ kind: "trial_chars", amount: S.trial }, { kind: "title_chars", amount: S.title }, { kind: "ai_own", amount: S.aiOwn }]);
  if (url.includes("deepl.com")) {
    S.calls.push("deepl");
    if (S.deepl === "down") throw new TypeError("fetch failed");
    return S.deepl === 200 ? json({ translations: new URLSearchParams(init.body).getAll("text").map((x) => ({ text: "D " + x })) }) : new Response("", { status: S.deepl });
  }
  if (url.includes("translation.googleapis.com")) {
    S.calls.push("google");
    return S.google === 200 ? json({ data: { translations: JSON.parse(init.body).q.map((x) => ({ translatedText: "G " + x })) } }) : new Response("", { status: S.google });
  }
  if (url.includes("api.openai.com")) {
    const b = JSON.parse(init.body);
    S.calls.push("openai:" + b.model + ":" + auth.replace("Bearer ", ""));
    const status = b.model === "gpt-6-luna" && S.newModel !== 200 ? S.newModel : S.openai;
    if (status !== 200) return new Response("", { status });
    if (b.model === "gpt-6-luna") assert.ok(!("temperature" in b) && !("max_tokens" in b));
    const o = JSON.parse(b.messages[1].content);
    for (const k of Object.keys(o)) o[k] = "O " + o[k];
    if (S.drop) delete o[2];
    return json({ choices: [{ message: { content: JSON.stringify(o) } }] });
  }
  throw new Error("unexpected fetch " + url);
};
process.env.OPENAI_API_KEY = "sk-shared"; process.env.DEEPL_API_KEY = "shared:fx";
const handler = (await import("../api/translate.js")).default;
const ask = (body, state = {}, google = true) => {
  S = { ...fresh(), ...state };
  if (google) process.env.GOOGLE_TRANSLATE_API_KEY = "g"; else delete process.env.GOOGLE_TRANSLATE_API_KEY;
  return new Promise((done) => {
    const res = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { done({ status: this.code, ...b }); }, end() { done({ status: this.code }); } };
    handler({ method: "POST", headers: { authorization: "Bearer fake.jwt.token" }, query: {}, body: { lines: ["raz", "", "dwa"], source: "PL", target: "EN", ...body } }, res);
  });
};
const names = () => S.calls.map((c) => c.split(":")[0]).join(" ");
let passed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log("ok  -", name); } catch (e) { console.error("FAIL -", name); throw e; } };
console.log = ((log) => (...a) => (/^translate: /.test(a[0]) ? null : log(...a)))(console.log);

await test("DeepL works: nobody else is asked", async () => {
  const r = await ask({}); assert.deepEqual(r.translations, ["D raz", "", "D dwa"]); assert.equal(r.provider, "deepl");
  assert.equal(names(), "deepl"); assert.ok(!r.fellBackFrom); assert.deepEqual(S.charged, [["trial_chars", 6]]);
});
await test("shared DeepL fails in any way: Google does it, counted once", async () => {
  for (const deepl of [456, 403, 429, 500, "down"]) {
    const r = await ask({}, { deepl }); assert.deepEqual(r.translations, ["G raz", "", "G dwa"]); assert.equal(r.fellBackFrom, "deepl");
    assert.equal(names(), "deepl google"); assert.deepEqual(S.charged, [["trial_chars", 6]]);
  }
});
await test("no Google key, or Google at its daily limit: OpenAI does it", async () => {
  let r = await ask({}, { deepl: 456 }, false); assert.deepEqual(r.translations, ["O raz", "", "O dwa"]); assert.equal(r.provider, "openai"); assert.equal(names(), "deepl openai");
  r = await ask({}, { deepl: 456, google: 403 }); assert.equal(r.provider, "openai"); assert.equal(names(), "deepl google openai");
});
await test("own DeepL key fails: falls back on the free allowance, and counts it", async () => {
  const r = await ask({}, { deeplKey: "own:fx", deepl: 456 }); assert.equal(r.provider, "google"); assert.deepEqual(S.charged, [["trial_chars", 6]]); assert.equal(r.usage.ownKey, true);
});
await test("own DeepL key fails with no allowance left, or unreadable: shared keys are not used", async () => {
  for (const s of [{ trial: 14999 }, { usageFails: true }]) {
    const r = await ask({}, { deeplKey: "own:fx", deepl: 456, ...s }); assert.equal(r.status, 502); assert.match(r.error, /allowance is used up/); assert.equal(names(), "deepl"); assert.deepEqual(S.charged, []);
  }
});
await test("own OpenAI key: used when DeepL fails, free allowance untouched, within its ceiling", async () => {
  const own = { deeplKey: "own:fx", deepl: 403, trial: 15000, openaiKey: "sk-user" };
  const r = await ask({}, own); assert.equal(r.provider, "openai"); assert.equal(S.calls.at(-1), "openai:gpt-6-luna:sk-user"); assert.deepEqual(S.charged, [["ai_own", 1]]);
  assert.equal((await ask({}, { ...own, aiOwn: 1000 })).status, 502);
});
await test("free allowance used up with no own key: still 402, nobody asked", async () => {
  assert.equal((await ask({}, { trial: 15000 })).status, 402); assert.equal(names(), "");
});
await test("titles fall back too, under their own ceiling", async () => {
  assert.equal((await ask({ kind: "title" }, { deepl: 456 })).provider, "google"); assert.deepEqual(S.charged, [["title_chars", 6]]);
  assert.equal((await ask({ kind: "title" }, { deepl: 456, deeplKey: "own:fx", title: 20000 })).status, 502);
});
await test("Google asked for and failing: OpenAI", async () => {
  const r = await ask({ provider: "google" }, { google: 500 }); assert.equal(r.fellBackFrom, "google"); assert.equal(names(), "google openai");
});
await test("OpenAI losing a line is a failure, never a shifted column", async () => {
  const r = await ask({}, { deepl: 456, drop: true }, false); assert.equal(r.status, 502); assert.deepEqual(S.charged, []);
});
await test("long songs: parts come back in order", async () => {
  const lines = Array.from({ length: 120 }, (_, i) => "w" + i);
  const r = await ask({ lines }, { deepl: 456 }, false); assert.deepEqual(r.translations, lines.map((l) => "O " + l)); assert.equal(S.calls.length, 4);
});
await test("a key that isn't allowed the new model: the old one, while it lasts", async () => {
  const r = await ask({}, { deepl: 456, newModel: 404 }, false); assert.equal(r.provider, "openai"); assert.match(S.calls.at(-1), /gpt-4o-mini/);
});
console.log(`\n${passed} passed`);
