// ============================================================================
//  Link resolver — Vercel serverless function (served at /api/resolve)
//
//  Turns a pasted Spotify or YouTube link into a song the user can add,
//  returning the same shape as /api/search so the picker can reuse it.
//  Spotify and YouTube run on the USER'S OWN keys (Martin, 12 Dec 2026):
//    - Spotify track URL    -> one track        } need the user's own Spotify
//    - Spotify album URL    -> its tracks       } app; without it:
//    - Spotify playlist URL -> its tracks (50)  } { results: [], error: "own_key_required" }
//    - YouTube URL          -> videos.list snippet on the user's own YouTube key;
//                              without one, YouTube's keyless oEmbed (title and
//                              channel). Best-effort "Artist - Title" parse.
//
//  GET /api/resolve?url=https://open.spotify.com/album/XXXX
//    -> { results: [{ title, artist, album, year }, ...] }
//
//  Discover (no key: Deezer's public API):
//  GET /api/resolve?artist=<name>  -> { albums: [{ id, name, year, tracks, type }] }
//  GET /api/resolve?albumId=<id>   -> { results: [{ title, artist, album, year }] }
// ============================================================================

import { ALLOW_HEADERS } from "./_auth.js";
import { mediaKeys, spotifyToken as tokenFor } from "./_ownkeys.js";


// The caller's own Spotify app token, or null (mk from mediaKeys()).
const spotifyToken = (mk) => tokenFor(mk.spotifyId, mk.spotifySecret);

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

async function fromSpotify(id, mk) {
  const token = await spotifyToken(mk);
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
async function fromSpotifyAlbum(id, mk) {
  const token = await spotifyToken(mk);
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

// ---- Discover on Deezer (no key) -------------------------------------------
const DIACRITICS = new RegExp("[\\u0300-\\u036f]", "g");
// Compare names ignoring case and diacritics (ś→s, ł→l, ó→o …).
const fold = (s) => (s || "").normalize("NFD").replace(DIACRITICS, "")
  .replace(/ł/g, "l").replace(/Ł/g, "L").toLowerCase().replace(/\s+/g, " ").trim();

async function dzGet(path) {
  const r = await fetch("https://api.deezer.com" + path);
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  return j && !j.error ? j : null;
}

// An artist NAME -> their albums, EPs and singles (the artist that really
// matches the name, not just the first hit).
export async function artistAlbums(name) {
  const want = fold(name);
  const j = await dzGet(`/search/artist?limit=10&q=${encodeURIComponent(name)}`);
  const items = (j && j.data) || [];
  const hit = items.find((a) => fold(a.name) === want)
    || items.find((a) => fold(a.name).includes(want) || want.includes(fold(a.name)));
  if (!hit) return [];
  const al = await dzGet(`/artist/${hit.id}/albums?limit=100`);
  const seen = new Set();
  return ((al && al.data) || [])
    .filter((a) => a.record_type !== "compile")
    .map((a) => ({ id: String(a.id), name: a.title || "", year: (a.release_date || "").slice(0, 4), tracks: a.nb_tracks || 0, type: a.record_type === "album" ? "album" : "single" }))
    .filter((a) => { const k = a.name.toLowerCase(); if (!a.name || seen.has(k)) return false; seen.add(k); return true; });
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

// A Spotify playlist link -> its tracks (first 50).
async function fromSpotifyPlaylist(id, mk) {
  const token = await spotifyToken(mk);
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

async function fromYouTube(id, mk) {
  if (mk.youtube) {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${id}&key=${encodeURIComponent(mk.youtube)}`);
    if (r.ok) {
      const sn = (await r.json()).items?.[0]?.snippet;
      if (sn) {
        const { artist, title } = parseYtTitle(sn.title);
        return { title, artist: artist || sn.channelTitle || "", album: "", year: (sn.publishedAt || "").slice(0, 4) };
      }
    }
  }
  // No key (or the key failed): YouTube's public oEmbed, which needs none.
  const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}`);
  if (!r.ok) return null;
  const o = await r.json().catch(() => null);
  if (!o || !o.title) return null;
  const { artist, title } = parseYtTitle(o.title);
  return { title, artist: artist || o.author_name || "", album: "", year: "" };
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
  res.setHeader("Cache-Control", "private, no-store");

  const url = (req.query.url || "").toString().trim();
  const isSpotify = /spotify/i.test(url);
  const mk = await mediaKeys(req, { spotify: isSpotify, youtube: !isSpotify && !!url });
  if (!mk.ok) return res.status(401).json({ error: "Unauthorized" });

  // Discovery (Deezer): browse an artist's albums, then an album's tracks.
  const artistQ = (req.query.artist || "").toString().trim();
  const byAlbumId = (req.query.albumId || "").toString().trim();
  try {
    if (artistQ) return res.status(200).json({ albums: await artistAlbums(artistQ) });
    if (byAlbumId) return res.status(200).json({ results: await albumTracks(byAlbumId) });
  } catch (e) {
    return res.status(502).json({ error: e.message || "Lookup failed." });
  }

  if (!url) return res.status(200).json({ results: [] });

  try {
    const sid = spotifyTrackId(url);
    const albumId = sid ? null : spotifyAlbumId(url);
    const playlistId = sid || albumId ? null : spotifyPlaylistId(url);
    const yid = sid || albumId || playlistId ? null : youtubeId(url);

    if ((sid || albumId || playlistId) && !mk.spotifyId) {
      return res.status(200).json({ results: [], error: "own_key_required", service: "Spotify" });
    }
    let results = [];
    if (sid) { const one = await fromSpotify(sid, mk); results = one && one.title ? [one] : []; }
    else if (albumId) results = await fromSpotifyAlbum(albumId, mk);
    else if (playlistId) results = await fromSpotifyPlaylist(playlistId, mk);
    else if (yid) { const one = await fromYouTube(yid, mk); results = one && one.title ? [one] : []; }
    else return res.status(200).json({ results: [], error: "unsupported" });

    return res.status(200).json({ results });
  } catch (e) {
    return res.status(502).json({ error: e.message || "Resolve failed." });
  }
}
