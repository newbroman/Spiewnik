// ============================================================================
//  Spotify lookup proxy — Vercel serverless function (served at /api/spotify)
//
//  Given a song title (and artist), finds the best-matching Spotify track and
//  returns its id, so the app can embed a player. Client Credentials flow on
//  the USER'S OWN Spotify app (client id + secret saved in Settings through
//  /api/keys; Martin, 12 Dec 2026: no shared fallback). Since Feb 2026 a
//  Spotify developer app needs Premium. Without keys: 403 own_key_required.
//
//  GET /api/spotify?title=Houston&artist=Daria%20ze%20%C5%9Al%C4%85ska
//    -> { id, name, artist, url, embedUrl }  (id null if nothing matched)
// ============================================================================

import { ALLOW_HEADERS } from "./_auth.js";
import { mediaKeys, spotifyToken, NEED_KEY } from "./_ownkeys.js";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", ALLOW_HEADERS);
  if (req.method === "OPTIONS") return res.status(204).end();
  res.setHeader("Cache-Control", "private, no-store");

  const mk = await mediaKeys(req, { spotify: true });
  if (!mk.ok) return res.status(401).json({ error: "Unauthorized" });
  if (!mk.spotifyId) return res.status(403).json(NEED_KEY("Spotify"));

  const title = (req.query.title || "").toString().trim();
  const artist = (req.query.artist || "").toString().trim();
  if (!title) return res.status(400).json({ error: "Missing title." });

  try {
    const token = await spotifyToken(mk.spotifyId, mk.spotifySecret);
    if (!token) return res.status(400).json({ error: "own_key_invalid", service: "Spotify", message: "Spotify refused your app's client id or secret. Check them in Settings." });
    const q = encodeURIComponent(`${title} ${artist}`.trim());
    const r = await fetch(`https://api.spotify.com/v1/search?q=${q}&type=track&limit=5`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error(`Spotify search error ${r.status}`);
    const j = await r.json();
    const items = j.tracks?.items || [];
    if (!items.length) return res.status(200).json({ id: null });

    // Prefer a track whose artist actually matches, else take the top hit.
    const key = (artist.split(/\s+/)[0] || "").toLowerCase();
    const pick = items.find((t) => (t.artists || []).some((a) => a.name.toLowerCase().includes(key))) || items[0];

    return res.status(200).json({
      id: pick.id,
      name: pick.name,
      artist: (pick.artists || []).map((a) => a.name).join(", "),
      url: pick.external_urls?.spotify,
      embedUrl: `https://open.spotify.com/embed/track/${pick.id}`,
    });
  } catch (e) {
    return res.status(502).json({ error: e.message || "Spotify lookup failed." });
  }
}
