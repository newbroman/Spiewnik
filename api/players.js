// ============================================================================
//  GET /api/players?title=&artist=  →  { deezer: "123" | null,
//                                        apple: { id, album, country } | null }
//
//  Finds the song on Deezer and on Apple Music (the iTunes catalogue) so the
//  Reader can offer their official embed players next to YouTube and Spotify.
//  Both lookups are keyless and free (14 Dec 2026, Martin: "a button for
//  Deezer or iTunes"). Signed-in users only, like the other media endpoints.
//
//  Matching is strict: the title must match after folding accents and
//  dropping bracketed bits ("(Live)", "[Remastered]"), and the artist must
//  share a word. A wrong song is worse than no player.
//
//  Apple's catalogue is per store, so we try the UK, Polish and US stores in
//  turn and report which one matched (the embed URL needs it).
// ============================================================================

import { ALLOW_HEADERS } from "./_auth.js";
import { mediaKeys } from "./_ownkeys.js";
import { makeLru, fold } from "./_lru.js";

const cache = makeLru(500);
const APPLE_STORES = ["gb", "pl", "us"];

const bare = (s) => fold((s || "").replace(/ł/g, "l").replace(/Ł/g, "L").replace(/\s*[([].*?[)\]]\s*/g, " ").replace(/\s+-\s+.*$/, "")).replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();
const words = (s) => new Set(bare(s).split(" ").filter((w) => w.length > 1));

export function sameSong(title, artist, candTitle, candArtist) {
  if (!bare(title) || bare(title) !== bare(candTitle)) return false;
  const want = words(artist);
  if (!want.size) return true;
  for (const w of words(candArtist)) if (want.has(w)) return true;
  return false;
}

export async function findDeezer(title, artist) {
  // Plain search: Deezer's artist:"…" track:"…" syntax returned nothing in Dec 2026.
  const q = `${artist} ${title}`.trim();
  const r = await fetch(`https://api.deezer.com/search?limit=15&q=${encodeURIComponent(q)}`);
  if (!r.ok) return null;
  const j = await r.json();
  const hit = (j.data || []).find((t) => t.readable !== false && sameSong(title, artist, t.title, t.artist && t.artist.name));
  return hit ? String(hit.id) : null;
}

export async function findApple(title, artist) {
  const term = encodeURIComponent(`${artist} ${title}`.trim());
  for (const country of APPLE_STORES) {
    const r = await fetch(`https://itunes.apple.com/search?media=music&entity=song&limit=15&country=${country}&term=${term}`,
      { headers: { Accept: "application/json" } });
    if (!r.ok) continue;
    const j = await r.json();
    const hit = (j.results || []).find((t) => t.trackId && t.collectionId && sameSong(title, artist, t.trackName, t.artistName));
    if (hit) return { id: String(hit.trackId), album: String(hit.collectionId), country };
  }
  return null;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", ALLOW_HEADERS);
  if (req.method === "OPTIONS") return res.status(204).end();
  res.setHeader("Cache-Control", "private, no-store");

  const mk = await mediaKeys(req, {});
  if (!mk.ok) return res.status(401).json({ error: "Unauthorized" });

  const title = (req.query.title || "").toString().trim().slice(0, 200);
  const artist = (req.query.artist || "").toString().trim().slice(0, 200);
  if (!title) return res.status(400).json({ error: "Missing title." });

  const key = bare(artist) + "|" + bare(title);
  const hit = cache.get(key);
  if (hit) return res.status(200).json(hit);

  const [deezer, apple] = await Promise.all([
    findDeezer(title, artist).catch(() => null),
    findApple(title, artist).catch(() => null),
  ]);
  const out = { deezer, apple };
  cache.set(key, out, 6 * 3600 * 1000);
  return res.status(200).json(out);
}
