// Checks for users' own YouTube and Spotify keys and Deezer Discover (task 22,
// stage C): node scripts/test-media-keys.mjs. All outside services are stubbed.
import assert from "node:assert/strict";

const state = {};
const reset = (o = {}) => Object.assign(state, { keys: {}, calls: [], saved: [] }, o);
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  const h = init.headers || {};
  const auth = h.Authorization || h.authorization || "";
  state.calls.push({ url, auth, body: init.body });
  if (url.includes("/.well-known/jwks.json")) return new Response("no", { status: 404 });
  if (url.includes("/auth/v1/user")) return json({ id: "user-1" });
  if (url.includes("/rpc/get_user_key")) return json(state.keys[JSON.parse(init.body).p_kind] ?? null);
  if (url.includes("/rpc/set_user_key")) { const b = JSON.parse(init.body); state.saved.push(b); return json(!!b.p_key); }
  if (url.startsWith("https://accounts.spotify.com/api/token")) {
    const ok = auth === "Basic " + Buffer.from("goodid00000000000000000000000000:goodsecret0000000000000000000000").toString("base64");
    return ok ? json({ access_token: "sp-token", expires_in: 3600 }) : json({ error: "invalid_client" }, 400);
  }
  if (url.startsWith("https://api.spotify.com/v1/search")) return json({ tracks: { items: [{ id: "t1", name: "Song", artists: [{ name: "Band" }], album: { name: "LP", release_date: "2020" }, external_urls: {} }] } });
  if (url.startsWith("https://api.spotify.com/v1/tracks/")) return json({ name: "Song", artists: [{ name: "Band" }], album: { name: "LP", release_date: "2020" } });
  if (url.startsWith("https://www.googleapis.com/youtube/v3/search")) return json({ items: [{ id: { videoId: "vid1" }, snippet: { title: "Band - Song", channelTitle: "Band" } }] });
  if (url.startsWith("https://www.googleapis.com/youtube/v3/videos")) {
    if (url.includes("key=AIzaGOOD")) return json({ items: [{ id: "x", snippet: { title: "Band - Song (Official Video)", channelTitle: "Band", publishedAt: "2019-01-01" } }] });
    if (url.includes("key=AIzaOFF")) return new Response('{"error":{"errors":[{"reason":"accessNotConfigured"}]}}', { status: 403 });
    return new Response('{"error":{"errors":[{"reason":"keyInvalid"}]}}', { status: 400 });
  }
  if (url.startsWith("https://www.youtube.com/oembed")) return json({ title: "Band - Song (Official Video)", author_name: "Band" });
  if (url.startsWith("https://itunes.apple.com/")) return json({ results: [{ trackName: "Song", artistName: "Band", collectionName: "LP", releaseDate: "2020-01-01" }, { trackName: "Other", artistName: "Band" }] });
  if (url.startsWith("https://api.deezer.com/search/artist")) return json({ data: [{ id: 7, name: "Kaśka Sochacka" }] });
  if (url.startsWith("https://api.deezer.com/artist/7/albums")) return json({ data: [{ id: 11, title: "Ta druga", release_date: "2024-11-15", record_type: "album" }, { id: 12, title: "Hits", record_type: "compile" }, { id: 13, title: "Wiosna", release_date: "2023-03-01", record_type: "single" }] });
  if (url.startsWith("https://api.deezer.com/album/11")) return json({ title: "Ta druga", release_date: "2024-11-15", artist: { name: "Kaśka Sochacka" }, tracks: { data: [{ title: "Pierwsza", artist: { name: "Kaśka Sochacka" } }] } });
  if (url.startsWith("https://api.deezer.com/search")) return json({ data: [{ title: "Third", artist: { name: "Band" }, album: { title: "EP" } }] });
  throw new Error("unexpected fetch " + url);
};
for (const k of ["YOUTUBE_API_KEY", "SPOTIFY_CLIENT_ID", "SPOTIFY_CLIENT_SECRET"]) process.env[k] = "SHARED-" + k; // must never be used

const youtube = (await import("../api/youtube.js")).default;
const spotify = (await import("../api/spotify.js")).default;
const search = (await import("../api/search.js")).default;
const resolve = (await import("../api/resolve.js")).default;
const keys = (await import("../api/keys.js")).default;

const req = (query = {}, body, method = "GET") => ({ method, headers: { authorization: "Bearer fake.jwt.token" }, query, url: "/api/x", body });
const call = (handler, r) => new Promise((done) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(b) { done({ status: this.statusCode, body: b }); }, end() { done({ status: this.statusCode }); } };
  handler(r, res);
});
const SP = { spotify_id: "goodid00000000000000000000000000", spotify_secret: "goodsecret0000000000000000000000" };
const sharedUsed = () => state.calls.some((c) => c.url.includes("SHARED-") || c.auth.includes(Buffer.from("SHARED-SPOTIFY_CLIENT_ID").toString("base64").slice(0, 12)));

let passed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log("ok  -", name); } catch (e) { console.error("FAIL -", name); throw e; } };

await test("YouTube lookup without own key: 403 own_key_required, no YouTube call", async () => {
  reset();
  const r = await call(youtube, req({ title: "Song", artist: "Band" }));
  assert.equal(r.status, 403); assert.equal(r.body.error, "own_key_required");
  assert.ok(!state.calls.some((c) => c.url.includes("googleapis.com")));
});
await test("YouTube lookup with own key: uses it", async () => {
  reset({ keys: { youtube: "AIzaGOOD" } });
  const r = await call(youtube, req({ title: "Song", artist: "Band" }));
  assert.equal(r.body.id, "vid1");
  assert.ok(state.calls.find((c) => c.url.includes("youtube/v3/search")).url.includes("key=AIzaGOOD"));
  assert.ok(!sharedUsed());
});
await test("Spotify lookup without own app: 403; with only an id still 403", async () => {
  reset(); assert.equal((await call(spotify, req({ title: "Song" }))).status, 403);
  reset({ keys: { spotify_id: SP.spotify_id } }); assert.equal((await call(spotify, req({ title: "Song" }))).status, 403);
});
await test("Spotify lookup with own app: token from the user's id+secret", async () => {
  reset({ keys: SP });
  const r = await call(spotify, req({ title: "Song", artist: "Band" }));
  assert.equal(r.body.id, "t1"); assert.ok(!sharedUsed());
});
await test("search without Spotify app: iTunes + Deezer only", async () => {
  reset();
  const r = await call(search, req({ q: "band song" }));
  assert.deepEqual(r.body.results.map((x) => x.title), ["Song", "Other", "Third"]);
  assert.ok(!state.calls.some((c) => c.url.includes("spotify.com")));
});
await test("search with Spotify app: Spotify included", async () => {
  reset({ keys: SP });
  await call(search, req({ q: "band song 2" }));
  assert.ok(state.calls.some((c) => c.url.startsWith("https://api.spotify.com/v1/search")));
});
await test("pasted Spotify playlist without own app: own_key_required", async () => {
  reset();
  const r = await call(resolve, req({ url: "https://open.spotify.com/playlist/abc123" }));
  assert.equal(r.body.error, "own_key_required"); assert.deepEqual(r.body.results, []);
});
await test("pasted Spotify link with own app: resolved", async () => {
  reset({ keys: SP });
  const r = await call(resolve, req({ url: "https://open.spotify.com/track/abc123" }));
  assert.deepEqual(r.body.results[0], { title: "Song", artist: "Band", album: "LP", year: "2020" });
});
await test("pasted YouTube link without key: keyless oEmbed", async () => {
  reset();
  const r = await call(resolve, req({ url: "https://youtu.be/dQw4w9WgXcQ" }));
  assert.deepEqual(r.body.results[0], { title: "Song", artist: "Band", album: "", year: "" });
  assert.ok(!state.calls.some((c) => c.url.includes("googleapis.com")));
});
await test("pasted YouTube link with own key: Data API on it", async () => {
  reset({ keys: { youtube: "AIzaGOOD" } });
  const r = await call(resolve, req({ url: "https://youtu.be/dQw4w9WgXcQ" }));
  assert.equal(r.body.results[0].year, "2019"); assert.ok(!sharedUsed());
});
await test("Discover on Deezer: artist albums (no compilations), album tracks", async () => {
  reset();
  const a = await call(resolve, req({ artist: "Kaska Sochacka" }));
  assert.deepEqual(a.body.albums.map((x) => [x.id, x.name, x.type]), [["11", "Ta druga", "album"], ["13", "Wiosna", "single"]]);
  const t = await call(resolve, req({ albumId: "11" }));
  assert.deepEqual(t.body.results, [{ title: "Pierwsza", artist: "Kaśka Sochacka", album: "Ta druga", year: "2024" }]);
  assert.ok(!state.calls.some((c) => c.url.includes("spotify")));
});
await test("save YouTube key: checked, then saved; disabled API explained", async () => {
  reset();
  let r = await call(keys, req({}, { op: "set", service: "youtube", key: "AIzaBAD" + "x".repeat(32) }, "POST"));
  assert.equal(r.status, 400); assert.equal(r.body.error, "invalid_key");
  r = await call(keys, req({}, { op: "set", service: "youtube", key: "AIzaOFF" + "x".repeat(32) }, "POST"));
  assert.equal(r.body.error, "api_not_enabled");
  assert.equal(state.saved.length, 0);
});
await test("save Spotify app: both values checked and saved; one alone refused; empty removes both", async () => {
  reset();
  let r = await call(keys, req({}, { op: "set", service: "spotify", id: SP.spotify_id, secret: "" }, "POST"));
  assert.equal(r.status, 400);
  r = await call(keys, req({}, { op: "set", service: "spotify", id: SP.spotify_id, secret: "wrongsecret00000000000000000000" }, "POST"));
  assert.equal(r.status, 400);
  r = await call(keys, req({}, { op: "set", service: "spotify", id: SP.spotify_id, secret: SP.spotify_secret }, "POST"));
  assert.deepEqual(r.body, { ok: true, service: "spotify", hasKey: true });
  assert.deepEqual(state.saved, [{ p_kind: "spotify_id", p_key: SP.spotify_id }, { p_kind: "spotify_secret", p_key: SP.spotify_secret }]);
  state.saved = [];
  r = await call(keys, req({}, { op: "set", service: "spotify", id: "", secret: "" }, "POST"));
  assert.equal(r.body.hasKey, false);
  assert.deepEqual(state.saved, [{ p_kind: "spotify_id", p_key: null }, { p_kind: "spotify_secret", p_key: null }]);
});
console.log(`\n${passed} passed`);
