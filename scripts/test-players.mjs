// Checks for the Deezer / Apple Music player lookup (14 Dec 2026): node scripts/test-players.mjs
// Stubs fetch; no network.
import assert from "node:assert/strict";

const state = { deezer: [], apple: {}, calls: [] };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url) => {
  url = String(url); state.calls.push(url);
  if (url.includes("/.well-known/jwks.json")) return new Response("no", { status: 404 });
  if (url.includes("/auth/v1/user")) return json({ id: "user-1", email: "t@example.com" });
  if (url.startsWith("https://api.deezer.com/search")) return json({ data: state.deezer });
  if (url.startsWith("https://itunes.apple.com/search")) {
    const c = new URL(url).searchParams.get("country");
    return json({ results: state.apple[c] || [] });
  }
  throw new Error("unexpected fetch " + url);
};

const { sameSong, findDeezer, findApple, default: players } = await import("../api/players.js");
const call = (r) => new Promise((done) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(b) { done({ status: this.statusCode, body: b }); }, end() { done({ status: this.statusCode }); } };
  players(r, res);
});
const req = (query, auth = true) => ({ method: "GET", headers: auth ? { authorization: "Bearer fake.jwt.token" } : {}, query, url: "/api/players" });

let passed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log("ok  -", name); } catch (e) { console.error("FAIL -", name); throw e; } };

await test("matching folds accents and ł, drops brackets and ' - Remastered'", () => {
  assert.ok(sameSong("Małomiasteczkowy", "Dawid Podsiadło", "Malomiasteczkowy (Live)", "Dawid Podsiadlo"));
  assert.ok(sameSong("Wonderwall", "Oasis", "Wonderwall - Remastered", "Oasis"));
  assert.ok(!sameSong("Wonderwall", "Oasis", "Wonderwall", "Ryan Adams"));
  assert.ok(!sameSong("Szum", "Kaśka Sochacka", "Szum na Bis", "Kaśka Sochacka"));
});
await test("Deezer: picks the matching track, skips unreadable ones", async () => {
  state.deezer = [
    { id: 1, title: "Szum", artist: { name: "Kaśka Sochacka" }, readable: false },
    { id: 2, title: "Szum na Bis", artist: { name: "Kaśka Sochacka" }, readable: true },
    { id: 3, title: "Szum", artist: { name: "Kaśka Sochacka" }, readable: true },
  ];
  assert.equal(await findDeezer("Szum", "Kaśka Sochacka"), "3");
  state.deezer = [{ id: 9, title: "Other", artist: { name: "X" } }];
  assert.equal(await findDeezer("Szum", "Kaśka Sochacka"), null);
});
await test("Apple: tries the UK, then Polish, then US store; reports the store", async () => {
  state.apple = { pl: [{ trackId: 11, collectionId: 22, trackName: "Szum", artistName: "Kaśka Sochacka" }] };
  assert.deepEqual(await findApple("Szum", "Kaśka Sochacka"), { id: "11", album: "22", country: "pl" });
  state.apple = {};
  assert.equal(await findApple("Szum", "Kaśka Sochacka"), null);
});
await test("endpoint: signed-out refused, missing title 400, result returned", async () => {
  assert.equal((await call(req({ title: "Szum" }, false))).status, 401);
  assert.equal((await call(req({}))).status, 400);
  state.deezer = [{ id: 5, title: "Szum", artist: { name: "Kaśka Sochacka" } }];
  state.apple = { gb: [{ trackId: 6, collectionId: 7, trackName: "Szum", artistName: "Kaśka Sochacka" }] };
  const r = await call(req({ title: "Szum", artist: "Kaśka Sochacka" }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { deezer: "5", apple: { id: "6", album: "7", country: "gb" } });
});
await test("endpoint: a repeat lookup is served from cache", async () => {
  state.calls = [];
  await call(req({ title: "Szum", artist: "Kaśka Sochacka" }));
  assert.ok(!state.calls.some((u) => u.includes("deezer.com") || u.includes("itunes.apple.com")));
});
console.log(`\n${passed} passed`);
