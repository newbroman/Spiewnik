// ============================================================================
//  Link resolver — Vercel serverless function (served at /api/resolve)
//
//  Turns a pasted Spotify or YouTube link into a song the user can add,
//  returning the same shape as /api/search so the picker can reuse it.
//    - Spotify track URL    -> one track (SPOTIFY_CLIENT_ID/SECRET)
//    - Spotify album URL    -> every track on the album (pick which to add)
//    - Spotify playlist URL -> its tracks (first 50)
//    - YouTube URL          -> videos.list snippet (YOUTUBE_API_KEY, 1 quota unit),
//                              with a best-effort "Artist - Title" parse.
//
//  GET /api/resolve?url=https://open.spotify.com/album/XXXX
//    -> { results: [{ title, artist, album, year }, ...] }
// ============================================================================

import { authorized, ALLOW_HEADERS } from "./_auth.js";

let spToken = { token: null, exp: 0 };
async function spotifyToken() {
  const id = process.env.SPOTIFY_CLIENT_ID, secret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!id || !secret) return null;
  if (spToken.token && Date.now() < spToken.exp) return spToken.token;
  const r = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${id}:${secret}`).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!r.ok) return null;
  const j = await r.json();
  spToken = { token: j.access_token, exp: Date.now() + (j.expires_in - 60) * 1000 };
  return spToken.token;
}

// "Artist - Title (Official Video)" -> { artist, title }
function parseYtTitle(raw) {
  let s = (raw || "").trim();
  // drop a trailing "| channel / extra" tail
  s = s.replace(/\s*\|\s*.*$/, "");
  // strip bracketed noise: (Official Video), [Audio], (Lyrics), (4K), (Remastered)…
  s = s.replace(/\s*[([][^)\]]*(official|video|audio|lyric|lyrics|mv|hd|4k|visuali[sz]er|remaster|live|teledysk)[^)\]]*[)\]]/gi, "");
  s = s.trim();
  const parts = s.split(/\s[–—-]\s/); // en/em dash or hyphen with spaces
  if (parts.length >= 2) return { artist: parts[0].trim(), title: parts.slice(1).join(" - ").trim() };
  return { artist: "", title: s };
}

async function fromSpotify(id) {
  const token = await spotifyToken();
  if (!token) return null;
  const r = await fetch(`https://api.spotify.com/v1/tracks/${id}`, {
    headers: { Authorization: "Bearer " + token },
  });
  if (!r.ok) return null;
  const t = await r.json();
  return {
    title: t.name || "",
    artist: (t.artists || []).map((a) => a.name).filter(Boolean).join(", "),
    album: t.album?.name || "",
    year: (t.album?.release_date || "").slice(0, 4),
  };
}

// A Spotify album link -> every track on the album, so the user can pick.
async function fromSpotifyAlbum(id) {
  const token = await spotifyToken();
  if (!token) return [];
  const r = await fetch(`https://api.spotify.com/v1/albums/${id}`, { headers: { Authorization: "Bearer " + token } });
  if (!r.ok) return [];
  const a = await r.json();
  const album = a.name || "";
  const year = (a.release_date || "").slice(0, 4);
  return (a.tracks?.items || [])
    .map((t) => ({ title: t.name || "", artist: (t.artists || []).map((x) => x.name).filter(Boolean).join(", "), album, year }))
    .filter((x) => x.title);
}

// An artist NAME -> their albums & singles, for browsing their catalogue.
// Compare names ignoring case and diacritics (ś→s, ł→l, ó→o …).
const DIACRITICS = new RegExp("[\\u0300-\\u036f]", "g");
// Compare names ignoring case and diacritics (ś→s, ł→l, ó→o …).
const fold = (s) => (s || "").normalize("NFD").replace(DIACRITICS, "")
  .replace(/ł/g, "l").replace(/Ł/g, "L").toLowerCase().replace(/\s+/g, " ").trim();

// GET a Spotify endpoint; if a limit is rejected (Spotify has been cutting
// limits for development-mode apps), retry with limit=10.
async function spGet(url, token) {
  const h = { headers: { Authorization: "Bearer " + token } };
  let r = await fetch(url, h);
  if (!r.ok && /limit=\d+/.test(url)) {
    const body = await r.text().catch(() => "");
    console.log("spotify", r.status, url.replace(/\?.*/, ""), body.slice(0, 160));
    r = await fetch(url.replace(/limit=\d+/, "limit=10"), h);
  }
  if (!r.ok) {
    console.log("spotify FAIL", r.status, url.replace(/\?.*/, ""), (await r.text().catch(() => "")).slice(0, 160));
    return null;
  }
  return r.json();
}

// Find the Spotify artist that really matches the name, not just the first hit.
async function findArtistId(name, token) {
  const want = fold(name);
  const tries = [name, want].filter((q, i, a) => q && a.indexOf(q) === i);
  for (const q of tries) {
    const j = await spGet(`https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=artist&limit=10`, token);
    const items = j?.artists?.items || [];
    console.log("discover search", JSON.stringify({ q, n: items.length, names: items.slice(0, 5).map((a) => a.name) }));
    const exact = items.find((a) => fold(a.name) === want);
    if (exact) return exact.id;
    const close = items.find((a) => fold(a.name).includes(want) || want.includes(fold(a.name)));
    if (close) return close.id;
  }
  return null;
}

async function artistAlbums(name) {
  const token = await spotifyToken();
  if (!token) { console.log("discover: no spotify token"); return []; }
  const artistId = await findArtistId(name, token);
  if (!artistId) { console.log("discover: no artist match", JSON.stringify({ name })); return []; }
  const j = await spGet(`https://api.spotify.com/v1/artists/${artistId}/albums?include_groups=album,single&limit=50`, token);
  const items = j?.items || [];
  console.log("discover albums", JSON.stringify({ name, artistId, n: items.length }));
  const seen = new Set();
  return items
    .map((a) => ({ id: a.id, name: a.name || "", year: (a.release_date || "").slice(0, 4), tracks: a.total_tracks || 0, type: a.album_type || "album" }))
    .filter((a) => { const k = a.name.toLowerCase(); if (!a.name || seen.has(k)) return false; seen.add(k); return true; });
}

// A Spotify playlist link -> its tracks (first 50).
async function fromSpotifyPlaylist(id) {
  const token = await spotifyToken();
  if (!token) return [];
  const r = await fetch(`https://api.spotify.com/v1/playlists/${id}/tracks?limit=50`, { headers: { Authorization: "Bearer " + token } });
  if (!r.ok) return [];
  const j = await r.json();
  return (j.items || [])
    .map((it) => {
      const t = it.track || {};
      return { title: t.name || "", artist: (t.artists || []).map((x) => x.name).filter(Boolean).join(", "), album: t.album?.name || "", year: (t.album?.release_date || "").slice(0, 4) };
    })
    .filter((x) => x.title);
}

async function fromYouTube(id) {
  const KEY = process.env.YOUTUBE_API_KEY;
  if (!KEY) return null;
  const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${id}&key=${KEY}`);
  if (!r.ok) return null;
  const j = await r.json();
  const sn = j.items?.[0]?.snippet;
  if (!sn) return null;
  const { artist, title } = parseYtTitle(sn.title);
  return { title, artist: artist || sn.channelTitle || "", album: "", year: (sn.publishedAt || "").slice(0, 4) };
}

function spotifyTrackId(url) {
  const m = url.match(/open\.spotify\.com\/track\/([A-Za-z0-9]+)/) || url.match(/spotify:track:([A-Za-z0-9]+)/);
  return m ? m[1] : null;
}
function spotifyAlbumId(url) {
  const m = url.match(/open\.spotify\.com\/album\/([A-Za-z0-9]+)/) || url.match(/spotify:album:([A-Za-z0-9]+)/);
  return m ? m[1] : null;
}
function spotifyPlaylistId(url) {
  const m = url.match(/open\.spotify\.com\/playlist\/([A-Za-z0-9]+)/) || url.match(/spotify:playlist:([A-Za-z0-9]+)/);
  return m ? m[1] : null;
}
function youtubeId(url) {
  const m =
    url.match(/[?&]v=([A-Za-z0-9_-]{6,})/) ||
    url.match(/youtu\.be\/([A-Za-z0-9_-]{6,})/) ||
    url.match(/youtube\.com\/(?:embed|shorts)\/([A-Za-z0-9_-]{6,})/);
  return m ? m[1] : null;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", ALLOW_HEADERS);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (!(await authorized(req))) return res.status(401).json({ error: "Unauthorized" });

  // Discovery: browse an artist's albums, then an album's tracks.
  const artistQ = (req.query.artist || "").toString().trim();
  const byAlbumId = (req.query.albumId || "").toString().trim();
  try {
    if (artistQ) return res.status(200).json({ albums: await artistAlbums(artistQ) });
    if (byAlbumId) return res.status(200).json({ results: await fromSpotifyAlbum(byAlbumId) });
  } catch (e) {
    return res.status(502).json({ error: e.message || "Lookup failed." });
  }

  const url = (req.query.url || "").toString().trim();
  if (!url) return res.status(200).json({ results: [] });

  try {
    const sid = spotifyTrackId(url);
    const albumId = sid ? null : spotifyAlbumId(url);
    const playlistId = sid || albumId ? null : spotifyPlaylistId(url);
    const yid = sid || albumId || playlistId ? null : youtubeId(url);

    let results = [];
    if (sid) { const one = await fromSpotify(sid); results = one && one.title ? [one] : []; }
    else if (albumId) results = await fromSpotifyAlbum(albumId);
    else if (playlistId) results = await fromSpotifyPlaylist(playlistId);
    else if (yid) { const one = await fromYouTube(yid); results = one && one.title ? [one] : []; }
    else return res.status(200).json({ results: [], error: "unsupported" });

    return res.status(200).json({ results });
  } catch (e) {
    return res.status(502).json({ error: e.message || "Resolve failed." });
  }
}
