// ============================================================================
//  Spotify links without the user's own Spotify app (Martin's album link, 28 Dec 2026).
//
//  Reads only what Spotify publishes for link previews, with no key: oEmbed
//  gives the name, the public page's description gives the artist. The songs
//  themselves then come from Deezer's public search. Spotify's API is still used
//  only with the user's own app (api/resolve.js).
// ============================================================================

const DIACRITICS = new RegExp("[\\u0300-\\u036f]", "g");
// Compare names ignoring case and diacritics (ś→s, ł→l, ó→o …).
export const fold = (s) => (s || "").normalize("NFD").replace(DIACRITICS, "")
  .replace(/ł/g, "l").replace(/Ł/g, "L").toLowerCase().replace(/\s+/g, " ").trim();
// "Song (feat. X) - Remastered 2011" and "Song" are the same song.
const bare = (s) => fold(s).replace(/\s*[([](?:feat|ft|with)\b[^)\]]*[)\]]/g, "").replace(/\s+-\s+(?:single|ep|(?:\d{4}\s+)?remaster(?:ed)?(?:\s+\d{4})?)$/, "").trim();

export async function dzGet(path) {
  const r = await fetch("https://api.deezer.com" + path);
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  return j && !j.error ? j : null;
}

// A Deezer album id -> its tracks.
export async function albumTracks(id) {
  if (!/^\d{1,15}$/.test(id)) return [];
  const a = await dzGet(`/album/${id}`);
  if (!a) return [];
  const album = a.title || "", year = (a.release_date || "").slice(0, 4);
  return ((a.tracks && a.tracks.data) || [])
    .map((t) => ({ title: t.title || "", artist: (t.artist && t.artist.name) || (a.artist && a.artist.name) || "", album, year }))
    .filter((x) => x.title);
}

// ---- What kind of link ------------------------------------------------------
// open.spotify.com/album/ID?si=…, /intl-pl/album/ID, /embed/album/ID, /user/NAME/playlist/ID, spotify:album:ID
export function parseSpotify(url) {
  const m = String(url).match(/^https?:\/\/(?:open|play)\.spotify\.com\/(?:[\w%.~-]+\/){0,2}(track|album|playlist|artist)\/([A-Za-z0-9]+)/i)
    || String(url).match(/^spotify:(?:user:[^:]+:)?(track|album|playlist|artist):([A-Za-z0-9]+)/i);
  return m ? { kind: m[1].toLowerCase(), id: m[2] } : null;
}

// Short share links lead to the full one by a redirect or by a script on the page.
const SHORT = /^(?:[\w-]+\.)?(?:spotify\.link|spotify\.app\.link|spoti\.fi)$/i;
const hostOf = (u) => { try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.hostname : ""; } catch { return ""; } };
export const isShortSpotify = (url) => SHORT.test(hostOf(url));
export async function expandShort(url) {
  let at = url;
  for (let hop = 0; hop < 4 && isShortSpotify(at); hop++) {
    const r = await fetch(at, { redirect: "manual", headers: PAGE, signal: AbortSignal.timeout(6000) });
    const next = r.headers.get("location");
    if (next) { at = new URL(next, at).toString(); continue; }
    const html = (await r.text()).replace(/\\\//g, "/");
    const m = html.match(/https:\/\/open\.spotify\.com\/(?:[\w%.~-]+\/){0,2}(?:track|album|playlist|artist)\/[A-Za-z0-9]+/i);
    return m ? m[0] : "";
  }
  return at;
}

// ---- Name and artist --------------------------------------------------------
const PAGE = { "User-Agent": "Spiewnik/2.0 (link preview)", Accept: "text/html", "Accept-Language": "en" };
const unescape = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

// "Listen to NAME on Spotify. ARTIST · Single · 2026 · 1 song." -> { artist, year, songs }
export function parsePage(html) {
  const tag = (html.match(/<meta\b[^>]*>/gi) || []).find((x) => /\bname=["']description["']/i.test(x)) || "";
  const c = tag.match(/\bcontent="([^"]*)"/i) || tag.match(/\bcontent='([^']*)'/i);
  const m = c && unescape(c[1]).match(/ on Spotify\. (.+?) · (?:Song|Single|Album|EP|Compilation)\b(.*)$/i);
  if (!m) return { artist: "", year: "", songs: 0 };
  return { artist: m[1].trim(), year: (m[2].match(/\b(?:19|20)\d\d\b/) || [""])[0], songs: Number((m[2].match(/(\d+) songs?\b/i) || [])[1] || 0) };
}

async function about({ kind, id }) {
  const link = `https://open.spotify.com/${kind}/${id}`;
  const get = (u, headers) => fetch(u, { headers, signal: AbortSignal.timeout(6000) }).then((r) => (r.ok ? r : null)).catch(() => null);
  const [name, page] = await Promise.all([
    get(`https://open.spotify.com/oembed?url=${encodeURIComponent(link)}`, { Accept: "application/json" })
      .then((r) => r && r.json()).then((j) => String((j && j.title) || "").trim()).catch(() => ""),
    kind === "artist" ? parsePage("") : get(link, PAGE).then((r) => (r ? r.text() : "")).then(parsePage).catch(() => parsePage("")),
  ]);
  return { name, ...page };
}

// ---- The songs --------------------------------------------------------------
const sameArtist = (found, want) => {
  const f = fold(found);
  return !!f && fold(want).split(/\s*,\s*/).some((w) => w && (f === w || f.includes(w) || w.includes(f)));
};
const songOf = (t) => ({ title: t.title || "", artist: (t.artist && t.artist.name) || "", album: (t.album && t.album.title) || "", year: "" });

// Songs for a track, album (or single) or artist link. Without the artist (the
// page didn't say), the songs or albums of exactly that name, for the user to pick from.
export async function songsWithoutKey(link) {
  const { name, artist, year, songs } = await about(link);
  if (!name) return [];
  const q = encodeURIComponent(`${artist} ${name}`.trim());

  if (link.kind === "artist") {
    const j = await dzGet(`/search?limit=40&q=${encodeURIComponent(`artist:"${name.replace(/"/g, "")}"`)}`);
    return ((j && j.data) || []).filter((t) => fold(t.artist && t.artist.name) === fold(name)).map(songOf);
  }
  if (link.kind === "track") {
    const j = await dzGet(`/search?limit=25&q=${q}`);
    const hits = ((j && j.data) || []).filter((t) => bare(t.title) === bare(name) && (!artist || sameArtist(t.artist && t.artist.name, artist))).map(songOf);
    if (!artist) return hits.slice(0, 10);
    return [{ title: name, artist, album: hits[0] ? hits[0].album : "", year }];
  }
  // A single is shared as an album link; with one song the answer is that song.
  if (artist && songs === 1) return [{ title: name, artist, album: name, year }];
  const j = await dzGet(`/search/album?limit=25&q=${q}`);
  const hits = ((j && j.data) || []).filter((a) => bare(a.title) === bare(name) && (!artist || sameArtist(a.artist && a.artist.name, artist)));
  // The edition with the same number of songs, if there is one.
  const best = hits.find((a) => songs && a.nb_tracks === songs) || hits[0];
  const pick = artist ? (best ? [best] : []) : hits.slice(0, 3);
  return (await Promise.all(pick.map((a) => albumTracks(String(a.id)).catch(() => [])))).flat();
}
