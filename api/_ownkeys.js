// ============================================================================
//  Users' own YouTube, Spotify and AudD keys for the media endpoints.
//
//  Martin, 12 Dec 2026: YouTube and Spotify run ONLY on a user's own keys, with
//  no fallback to the shared ones (Deezer and iTunes still find songs). Keys are
//  saved through /api/keys and read here with the user's own JWT
//  (public.get_user_key, migration 003).
//
//  The legacy passphrase mode (single user, no account) keeps the server's own
//  env keys, as before.
// ============================================================================

import { getUser, passphraseOk } from "./_auth.js";
import { rpc } from "./_supa.js";

// Who is calling and which media keys they have. Resolves to
//   { ok: false }                                  not signed in
//   { ok: true, youtube, spotifyId, spotifySecret, audd } (each a string or null)
// A failed key lookup counts as "no key": the feature just stays off.
export async function mediaKeys(req, { youtube = false, spotify = false, audd = false } = {}) {
  if (passphraseOk(req)) {
    return {
      ok: true,
      youtube: youtube ? process.env.YOUTUBE_API_KEY || null : null,
      spotifyId: spotify ? process.env.SPOTIFY_CLIENT_ID || null : null,
      spotifySecret: spotify ? process.env.SPOTIFY_CLIENT_SECRET || null : null,
      audd: audd ? process.env.AUDD_API_TOKEN || null : null,
    };
  }
  const user = await getUser(req);
  if (!user) return { ok: false };
  const get = (kind) => rpc(user, "get_user_key", { p_kind: kind })
    .then((k) => (typeof k === "string" && k.trim() ? k.trim() : null))
    .catch((e) => { console.log("mediaKeys: lookup failed", kind, e && e.message); return null; });
  const [yt, sid, ssec, au] = await Promise.all([
    youtube ? get("youtube") : null,
    spotify ? get("spotify_id") : null,
    spotify ? get("spotify_secret") : null,
    audd ? get("audd") : null,
  ]);
  return { ok: true, youtube: yt, spotifyId: sid && ssec ? sid : null, spotifySecret: sid && ssec ? ssec : null, audd: au };
}

// Spotify app token (Client Credentials), cached per client id.
const spTokens = new Map();
export async function spotifyToken(id, secret) {
  if (!id || !secret) return null;
  const hit = spTokens.get(id);
  if (hit && hit.secret === secret && Date.now() < hit.exp) return hit.token;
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
  if (spTokens.size > 500) spTokens.clear();
  spTokens.set(id, { token: j.access_token, secret, exp: Date.now() + (j.expires_in - 60) * 1000 });
  return j.access_token;
}

// The answer when a feature needs a key the user hasn't added. Not a 200, so
// the Reader doesn't save "no video" on the song and tries again once a key is set.
export const NEED_KEY = (service) => ({ error: "own_key_required", service, message: `Add your own ${service} key in Settings to use this.` });
