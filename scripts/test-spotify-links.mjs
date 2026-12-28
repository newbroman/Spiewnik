// Checks for Spotify links without the user's own Spotify app: node scripts/test-spotify-links.mjs
// All outside services are stubbed; the page and Deezer answers follow what they gave for Martin's link on 28 Dec 2026.
import assert from "node:assert/strict";
import { findMediaLink } from "../src/lib/shareList.js";

const state = {};
const reset = (o = {}) => Object.assign(state, { keys: {}, calls: [], pages: true, apiDown: false }, o);
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
const page = (d) => new Response(`<html><head><meta charset="utf-8"><meta property="og:type" content="music.album"><meta name="description" content="${d}"></head></html>`);
const NAMES = { "album/SINGLE1": "tylko kochaj mnie", "album/LP1": "Ta druga", "track/T1": "tylko kochaj mnie", "track/T2": "Rock &amp; Roll", "artist/A1": "Zalia" };
const PAGES = {
  "album/SINGLE1": "Listen to tylko kochaj mnie on Spotify. Zalia · Single · 2026 · 1 song.",
  "album/LP1": "Listen to Ta druga on Spotify. Kaśka Sochacka · Album · 2024 · 2 songs.",
  "track/T1": "Listen to tylko kochaj mnie on Spotify. Zalia · Song · 2026.",
  "track/T2": "Listen to Rock &amp; Roll on Spotify. Guns N&#x27; Roses · Song · 1991.",
};
globalThis.fetch = async (url, init = {}) => {
  url = String(url); state.calls.push(url);
  if (url.includes("/.well-known/jwks.json")) return new Response("no", { status: 404 });
  if (url.includes("/auth/v1/user")) return json({ id: "user-1" });
  if (url.includes("/rpc/get_user_key")) return json(state.keys[JSON.parse(init.body).p_kind] ?? null);
  if (url.startsWith("https://accounts.spotify.com/api/token")) return json({ access_token: "sp-token", expires_in: 3600 });
  if (url.startsWith("https://api.spotify.com/")) {
    if (state.apiDown) return json({ error: { status: 403 } }, 403);
    if (url.includes("/v1/albums/")) return json({ name: "LP", release_date: "2020", tracks: { items: [{ name: "From the API", artists: [{ name: "Band" }] }] } });
    if (/\/v1\/playlists\/P1\/items\?limit=50$/.test(url)) return json({ items: [{ item: { name: "In a list", artists: [{ name: "Band" }], album: { name: "LP", release_date: "2020" } } }] });
    if (url.includes("/v1/search")) return Number(new URL(url).searchParams.get("limit")) > 10 ? json({ error: { status: 400, message: "Invalid limit" } }, 400) : json({ tracks: { items: [{ name: "Found", artists: [{ name: "Band" }], album: { name: "LP" } }] } });
    return json({}, 404);
  }
  if (url.startsWith("https://itunes.apple.com/")) return json({ results: [] });
  if (url.startsWith("https://open.spotify.com/oembed")) {
    const k = new URL(url).searchParams.get("url").replace("https://open.spotify.com/", "");
    return NAMES[k] ? json({ title: NAMES[k].replace("&amp;", "&") }) : json({}, 404);
  }
  if (url.startsWith("https://open.spotify.com/")) { const d = PAGES[url.slice(25)]; return state.pages && d ? page(d) : new Response("<title>Spotify – Web Player</title>"); }
  if (url === "https://spotify.link/redir") return new Response("", { status: 307, headers: { Location: "https://spotify.app.link/redir?_p=1" } });
  if (url.startsWith("https://spotify.app.link/redir")) return new Response('<script>window.top.location.replace("https:\\/\\/open.spotify.com\\/album\\/SINGLE1?si=x")</script>');
  if (url === "https://spotify.link/evil") return new Response("", { status: 302, headers: { Location: "http://127.0.0.1/admin" } });
  if (url.startsWith("https://api.deezer.com/")) {
    const u = new URL(url), q = u.searchParams.get("q") || "";
    if (u.pathname === "/search/album") {
      if (/Ta druga/.test(q)) return json({ data: [{ id: 9, title: "Ta druga", artist: { name: "Someone Else" }, nb_tracks: 2 }, { id: 10, title: "Ta druga (Live)", artist: { name: "Kaśka Sochacka" }, nb_tracks: 5 }, { id: 11, title: "Ta druga", artist: { name: "Kaśka Sochacka" }, nb_tracks: 2 }] });
      return json({ data: [{ id: 21, title: "tylko kochaj mnie", artist: { name: "Zalia" }, nb_tracks: 1 }, { id: 22, title: "Tylko Kochaj Mnie", artist: { name: "Shine" }, nb_tracks: 1 }, { id: 23, title: "Kochaj tylko mnie", artist: { name: "Various Artists" }, nb_tracks: 17 }] });
    }
    if (u.pathname === "/search") {
      if (q.startsWith('artist:"Zalia"')) return json({ data: [{ title: "One", artist: { name: "Zalia" }, album: { title: "X" } }, { title: "Two", artist: { name: "Not Zalia" } }] });
      return json({ data: [{ title: "tylko kochaj mnie", artist: { name: "Zalia" }, album: { title: "tylko kochaj mnie" } }, { title: "Tylko kochaj mnie", artist: { name: "Męskie Granie Orkiestra" }, album: { title: "Męskie Granie 2026" } }] });
    }
    const T = { 11: ["Kaśka Sochacka", "Ta druga", ["Pierwsza", "Druga"]], 21: ["Zalia", "tylko kochaj mnie", ["tylko kochaj mnie"]], 22: ["Shine", "Tylko Kochaj Mnie", ["Tylko Kochaj Mnie"]] }[u.pathname.split("/")[2]];
    if (T) return json({ title: T[1], release_date: "2024-01-01", artist: { name: T[0] }, tracks: { data: T[2].map((title) => ({ title, artist: { name: T[0] } })) } });
  }
  throw new Error("unexpected fetch " + url);
};

const resolve = (await import("../api/resolve.js")).default;
const search = (await import("../api/search.js")).default;
const call = (handler, query) => new Promise((done) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(b) { done({ status: this.statusCode, body: b }); }, end() { done({ status: this.statusCode }); } };
  handler({ method: "GET", headers: { authorization: "Bearer fake.jwt.token" }, query, url: "/api/x" }, res);
});
const open = async (url) => (await call(resolve, { url })).body;
const SP = { spotify_id: "id", spotify_secret: "secret" };
const SINGLE = { title: "tylko kochaj mnie", artist: "Zalia", album: "tylko kochaj mnie", year: "2026" };

let passed = 0;
const test = async (name, fn) => { reset(); try { await fn(); passed++; console.log("ok  -", name); } catch (e) { console.error("FAIL -", name); throw e; } };

await test("Martin's link: a single shared as an album gives that one song", async () => {
  const b = await open("https://open.spotify.com/album/SINGLE1?si=LoscDhAKQhCwdn84TLZ6kA&utm_source=copy-link&sci=spotify%3Acard-config%3A42KSbaSpqcZOeiFDFE6Rx9");
  assert.deepEqual(b, { results: [SINGLE] });
  assert.ok(!state.calls.some((c) => c.includes("api.spotify.com") || c.includes("accounts.spotify.com")));
});
await test("other shapes of the same link", async () => {
  for (const u of ["https://open.spotify.com/intl-pl/album/SINGLE1?si=x", "https://open.spotify.com/embed/album/SINGLE1", "http://open.spotify.com/album/SINGLE1", "spotify:album:SINGLE1", "https://spotify.link/redir"])
    assert.deepEqual((await open(u)).results, [SINGLE], u);
});
await test("an album: its songs, from the right artist and edition", async () => {
  const b = await open("https://open.spotify.com/album/LP1?si=x");
  assert.deepEqual(b.results.map((x) => [x.title, x.artist, x.album]), [["Pierwsza", "Kaśka Sochacka", "Ta druga"], ["Druga", "Kaśka Sochacka", "Ta druga"]]);
});
await test("a song: that song; accented and escaped names survive", async () => {
  assert.deepEqual((await open("https://open.spotify.com/track/T1?si=x")).results, [SINGLE]);
  assert.deepEqual((await open("https://open.spotify.com/track/T2")).results, [{ title: "Rock & Roll", artist: "Guns N' Roses", album: "", year: "1991" }]);
});
await test("page without the artist: the same-named songs to pick from", async () => {
  reset({ pages: false });
  assert.deepEqual((await open("https://open.spotify.com/album/SINGLE1")).results.map((x) => x.artist), ["Zalia", "Shine"]);
  assert.deepEqual((await open("https://open.spotify.com/track/T1")).results.map((x) => x.artist), ["Zalia", "Męskie Granie Orkiestra"]);
});
await test("an artist link: that artist's songs", async () => {
  assert.deepEqual((await open("https://open.spotify.com/artist/A1")).results.map((x) => x.title), ["One"]);
});
await test("a playlist: needs the own app, and works with it", async () => {
  assert.equal((await open("https://open.spotify.com/playlist/P1")).error, "own_key_required");
  reset({ keys: SP }); assert.deepEqual((await open("https://open.spotify.com/playlist/P1?si=x")).results.map((x) => x.title), ["In a list"]);
});
await test("own app: used first; if Spotify refuses, the link still opens", async () => {
  reset({ keys: SP }); assert.deepEqual((await open("https://open.spotify.com/album/SINGLE1")).results.map((x) => x.title), ["From the API"]);
  reset({ keys: SP, apiDown: true }); assert.deepEqual((await open("https://open.spotify.com/album/SINGLE1")).results, [SINGLE]);
});
await test("own app: search asks for no more than Spotify allows", async () => {
  reset({ keys: SP }); state.calls.length = 0;
  const j = await call(search, { q: "limit check" }).catch(() => null);
  assert.ok(j && j.body.results.some((x) => x.title === "Found"));
});
await test("a short link can't lead the server elsewhere; unknown or podcast links find nothing", async () => {
  assert.equal((await open("https://spotify.link/evil")).error, "unsupported");
  assert.ok(!state.calls.some((c) => c.includes("127.0.0.1")));
  assert.equal((await open("https://open.spotify.com/episode/E1")).error, "unsupported");
  assert.deepEqual((await open("https://open.spotify.com/album/GONE")).results, []);
});
await test("links are found inside shared or pasted text", async () => {
  const l = "https://open.spotify.com/album/SINGLE1?si=x&utm_source=copy-link";
  assert.equal(findMediaLink(l), l);
  assert.equal(findMediaLink(`Posłuchaj: ${l} śpiewnik`), l);
  assert.equal(findMediaLink("https://spotify.link/abc."), "https://spotify.link/abc");
  assert.equal(findMediaLink("https://spotify.app.link/abc"), "https://spotify.app.link/abc");
  assert.equal(findMediaLink("https://m.youtube.com/watch?v=dQw4w9WgXcQ"), "https://m.youtube.com/watch?v=dQw4w9WgXcQ");
  assert.equal(findMediaLink("https://example.com/?from=spotify.com"), "");
  assert.equal(findMediaLink("Zalia tylko kochaj mnie"), "");
});
console.log(`\n${passed} passed`);
