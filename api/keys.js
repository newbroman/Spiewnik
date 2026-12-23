// ============================================================================
//  Users' own service keys (served at /api/keys)
//
//  Martin, 12 Dec 2026: the app relies on users' own keys as much as possible.
//  This endpoint saves (or removes) a user's own key for a service after
//  checking it with that service. Keys live in public.user_keys (migration
//  003) and are never sent back to the browser. The DeepL key keeps its own
//  route (/api/translate op "setkey"); which keys are saved comes back in
//  /api/translate op "usage" as `keys`.
//
//  CONTRACT — POST, JSON body, Authorization: Bearer <supabase token>
//    { op: "set", service: "openai" | "youtube" | "audd", key: string }   empty = remove
//    { op: "set", service: "spotify", id: string, secret: string } both empty = remove
//    -> 200 { ok: true, service, hasKey: boolean }
//    -> 400 { error: "invalid_key", message }  ·  400 unknown service
//    -> 401 not signed in  ·  502 the service couldn't check the key
//    -> 503 { error: "store_unavailable" } (e.g. migration 003 not applied)
//
//  Services: "openai" (stage B); "youtube" and "spotify" (stage C, optional);
//  "audd" (identify a song playing nearby; migration 004).
// ============================================================================

import { getUser, ALLOW_HEADERS } from "./_auth.js";
import { rpc } from "./_supa.js";

// Each service: how to recognise a key, and how to check it with the provider.
// check() resolves to "ok" | "invalid" | "unavailable".
export const SERVICES = {
  openai: {
    kind: "openai",
    looksLike: (k) => /^sk-[A-Za-z0-9_-]{20,}$/.test(k) && k.length <= 300,
    check: async (k) => {
      try {
        const r = await fetch("https://api.openai.com/v1/models", { headers: { Authorization: "Bearer " + k } });
        if (r.ok) return "ok";
        if (r.status === 401 || r.status === 403) return "invalid";
        return "unavailable";
      } catch { return "unavailable"; }
    },
    name: "OpenAI",
  },
  youtube: {
    kind: "youtube",
    looksLike: (k) => /^[A-Za-z0-9_-]{30,60}$/.test(k),
    check: async (k) => {
      try {
        // videos.list costs 1 unit of the user's own daily quota.
        const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=id&id=dQw4w9WgXcQ&key=${encodeURIComponent(k)}`);
        if (r.ok) return "ok";
        const body = await r.text().catch(() => "");
        if (r.status === 400 || /API_KEY_INVALID|keyInvalid/i.test(body)) return "invalid";
        if (r.status === 403 && /accessNotConfigured|SERVICE_DISABLED|has not been used|disabled/i.test(body)) return "not_enabled";
        if (r.status === 403) return "invalid";
        return "unavailable";
      } catch { return "unavailable"; }
    },
    name: "YouTube",
    notEnabled: "That key works, but the YouTube Data API v3 isn't switched on for it. Enable it in Google Cloud Console, then save again.",
  },
  // Two values: a Spotify app's client id and secret (developer.spotify.com).
  spotify: {
    kinds: ["spotify_id", "spotify_secret"],
    looksLike: (id, secret) => /^[A-Za-z0-9]{20,64}$/.test(id) && /^[A-Za-z0-9]{20,64}$/.test(secret),
    check: async (id, secret) => {
      try {
        const r = await fetch("https://accounts.spotify.com/api/token", {
          method: "POST",
          headers: { Authorization: "Basic " + Buffer.from(`${id}:${secret}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
          body: "grant_type=client_credentials",
        });
        if (r.ok) return "ok";
        if (r.status === 400 || r.status === 401) return "invalid";
        return "unavailable";
      } catch { return "unavailable"; }
    },
    name: "Spotify",
  },
  // AudD music recognition (/api/recognize).
  audd: {
    kind: "audd",
    looksLike: (k) => /^[A-Za-z0-9]{20,64}$/.test(k),
    // Sends the token with no audio, so nothing is recognised. A good token is
    // then expected to get some other error ("no file"). Treating 900 and 901
    // as "bad token" is a best guess from AudD's docs, NOT verified against
    // the real service.
    check: async (k) => {
      try {
        const fd = new FormData();
        fd.append("api_token", k);
        const r = await fetch("https://api.audd.io/", { method: "POST", body: fd });
        const j = await r.json();
        const code = Number(j && j.error && j.error.error_code);
        if (code === 900 || code === 901) return "invalid";
        return r.ok && j && j.status ? "ok" : "unavailable";
      } catch { return "unavailable"; }
    },
    name: "AudD",
  },
};

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", ALLOW_HEADERS);
  if (req.method === "OPTIONS") return res.status(204).end();
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });

  const user = await getUser(req);
  if (!user) return res.status(401).json({ error: "Unauthorized" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  body = body && typeof body === "object" ? body : {};
  if (body.op !== "set") return res.status(400).json({ error: "Unknown operation." });

  const service = String(body.service || "");
  const svc = Object.prototype.hasOwnProperty.call(SERVICES, service) ? SERVICES[service] : null;
  if (!svc) return res.status(400).json({ error: "Unknown service." });

  // Spotify is two values; the others one. vals = what gets checked and saved.
  const vals = svc.kinds
    ? [String(body.id == null ? "" : body.id).trim(), String(body.secret == null ? "" : body.secret).trim()]
    : [String(body.key == null ? "" : body.key).trim()];
  const removing = vals.every((v) => !v);
  if (!removing) {
    const an = /^[AEIOU]/.test(svc.name) ? "an" : "a";   // "an AudD key"
    if (vals.some((v) => !v) || !svc.looksLike(...vals)) {
      return res.status(400).json({ error: "invalid_key", message: svc.kinds ? `Add both the client ID and the client secret of your ${svc.name} app.` : `That doesn't look like ${an} ${svc.name} key.` });
    }
    const verdict = await svc.check(...vals);
    if (verdict === "invalid") return res.status(400).json({ error: "invalid_key", message: `${svc.name} rejected ${svc.kinds ? "those details" : "that key"}. Check you copied ${svc.kinds ? "them" : "the whole key"}.` });
    if (verdict === "not_enabled") return res.status(400).json({ error: "api_not_enabled", message: svc.notEnabled });
    if (verdict !== "ok") return res.status(502).json({ error: "service_unavailable", message: `Couldn't reach ${svc.name} to check the key. Try again.` });
  }

  try {
    const kinds = svc.kinds || [svc.kind];
    for (let i = 0; i < kinds.length; i++) {
      await rpc(user, "set_user_key", { p_kind: kinds[i], p_key: removing ? null : vals[i] });
    }
    return res.status(200).json({ ok: true, service, hasKey: !removing });
  } catch (e) {
    console.log("keys: save failed", e && e.message, e && e.detail);
    return res.status(503).json({ error: "store_unavailable", message: "Couldn't save the key right now." });
  }
}
