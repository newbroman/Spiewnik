// ============================================================================
//  Song search proxy — Vercel serverless function (served at /api/search)
//
//  Looks up songs by artist and/or title across several catalogues and merges
//  the results, so niche repertoire (e.g. Polish artists) still shows up when
//  one source is thin. Sources, in priority order:
//    1. Spotify  — only with the USER'S OWN Spotify app (Settings; Martin,
//                  12 Dec 2026: no shared Spotify key)
//    2. iTunes   — free, no key, good mainstream international coverage
//    3. Deezer   — free, no key, strong European catalogue
//  Any source that is unconfigured or fails is simply skipped.
//
//  GET /api/search?q=kaśka%20sochocka
//    -> { results: [{ title, artist, album, year }] }
//
//  Merged results are kept in a small in-memory LRU (≈200 entries, 1 hour)
//  keyed by the folded query. Responses are per authenticated request, so they
//  are marked private / no-store rather than CDN-cacheable.
// ============================================================================

import { ALLOW_HEADERS } from "./_auth.js";
import { mediaKeys, spotifyToken } from "./_ownkeys.js";
// Accent/case-insensitive fold, so "Życie" and "Zycie" count as the same song.
import { makeLru, fold } from "./_lru.js";

const cache = makeLru(200);
const TTL = 60 * 60 * 1000;


async function fromSpotify(q, mk) {
  if (!mk.spotifyId) return [];
  const token = await spotifyToken(mk.spotifyId, mk.spotifySecret);
  if (!token) return [];
  // Spotify allows at most 10 since February 2026; more is refused.
  const r = await fetch(
    `https://api.spotify.com/v1/search?type=track&limit=10&q=${encodeURIComponent(q)}`,
    { headers: { Authorization: "Bearer " + token } }
  );
  if (!r.ok) return [];
  const j = await r.json();
  return (j.tracks?.items || []).map((t) => ({
    title: t.name || "",
    artist: (t.artists || []).map((a) => a.name).filter(Boolean).join(", "),
    album: t.album?.name || "",
    year: (t.album?.release_date || "").slice(0, 4),
  }));
}

async function fromItunes(q) {
  const r = await fetch(
    `https://itunes.apple.com/search?media=music&entity=song&limit=25&term=${encodeURIComponent(q)}`,
    { headers: { Accept: "application/json" } }
  );
  if (!r.ok) return [];
  const j = await r.json();
  return (j.results || []).map((t) => ({
    title: t.trackName || "",
    artist: t.artistName || "",
    album: t.collectionName || "",
    year: (t.releaseDate || "").slice(0, 4),
  }));
}

async function fromDeezer(q) {
  const r = await fetch(`https://api.deezer.com/search?limit=25&q=${encodeURIComponent(q)}`);
  if (!r.ok) return [];
  const j = await r.json();
  return (j.data || []).map((t) => ({
    title: t.title || "",
    artist: t.artist?.name || "",
    album: t.album?.title || "",
    year: "",
  }));
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", ALLOW_HEADERS);
  if (req.method === "OPTIONS") return res.status(204).end();
  res.setHeader("Cache-Control", "private, no-store");
  const mk = await mediaKeys(req, { spotify: true });
  if (!mk.ok) return res.status(401).json({ error: "Unauthorized" });

  const q = (req.query.q || "").toString().trim().slice(0, 200);
  if (!q) return res.status(200).json({ results: [] });
  const key = (mk.spotifyId ? "sp|" : "") + fold(q); // Spotify users get different results
  const hit = cache.get(key);
  if (hit) return res.status(200).json({ results: hit });

  try {
    const [sp, it, dz] = await Promise.all([
      fromSpotify(q, mk).catch(() => []),
      fromItunes(q).catch(() => []),
      fromDeezer(q).catch(() => []),
    ]);
    // Spotify first (cleanest metadata), then iTunes, then Deezer; dedup by artist|title.
    const seen = new Set();
    const results = [...sp, ...it, ...dz]
      .filter((x) => {
        if (!x.title || !x.artist) return false;
        const k = fold(x.artist) + "|" + fold(x.title);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 40);
    if (results.length) cache.set(key, results, TTL);
    return res.status(200).json({ results });
  } catch (e) {
    return res.status(502).json({ error: e.message || "Search failed." });
  }
}
