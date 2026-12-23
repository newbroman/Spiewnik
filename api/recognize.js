// ============================================================================
//  "Identify a song playing nearby" (served at /api/recognize)
//
//  Sends a short recording to AudD (https://docs.audd.io) on the USER'S OWN
//  token (saved in Settings through /api/keys; Martin, 23 Dec 2026: no shared
//  key, no fallback, no trial). Neither the audio nor the token is logged or
//  stored here.
//
//  CONTRACT — POST, JSON body, Authorization: Bearer <supabase token>
//    { audio: base64, mime?: string }
//    -> 200 { found: true, artist, title }
//    -> 200 { found: false }                       nothing recognised
//    -> 200 { found: false, error }                "invalid_key" | "audd_error" | "unavailable"
//    -> 400 no audio  ·  413 too_large  ·  401 not signed in
//    -> 403 { error: "own_key_required", service: "AudD" }
// ============================================================================

import { ALLOW_HEADERS } from "./_auth.js";
import { mediaKeys, NEED_KEY } from "./_ownkeys.js";

export const config = { maxDuration: 30, api: { bodyParser: { sizeLimit: "2mb" } } };

// 10 s of compressed audio is around 200 KB; this leaves plenty of room.
export const MAX_AUDIO_B64 = 1.5 * 1024 * 1024;

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", ALLOW_HEADERS);
  if (req.method === "OPTIONS") return res.status(204).end();
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const mk = await mediaKeys(req, { audd: true });
  if (!mk.ok) return res.status(401).json({ error: "Unauthorized" });
  if (!mk.audd) return res.status(403).json(NEED_KEY("AudD"));

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  const audio = body && typeof body.audio === "string" ? body.audio : "";
  if (!audio) return res.status(400).json({ error: "No audio." });
  if (audio.length > MAX_AUDIO_B64) return res.status(413).json({ error: "too_large" });
  const buf = Buffer.from(audio, "base64");
  if (!buf.length) return res.status(400).json({ error: "Empty audio." });

  const mime = String((body && body.mime) || "").includes("mp4") ? "audio/mp4" : "audio/webm";
  const fd = new FormData();
  fd.append("api_token", mk.audd);
  fd.append("file", new Blob([buf], { type: mime }), mime === "audio/mp4" ? "clip.mp4" : "clip.webm");

  let j;
  try {
    const r = await fetch("https://api.audd.io/", { method: "POST", body: fd });
    j = await r.json();
  } catch {
    return res.status(200).json({ found: false, error: "unavailable" });
  }
  if (!j || j.status !== "success") {
    const code = Number(j && j.error && j.error.error_code) || 0;
    console.log("recognize: AudD error", code);   // the code only
    return res.status(200).json({ found: false, error: code === 900 || code === 901 ? "invalid_key" : "audd_error" });
  }
  const hit = j.result && !Array.isArray(j.result) ? j.result : null;
  const artist = String((hit && hit.artist) || "").trim();
  const title = String((hit && hit.title) || "").trim();
  if (!title) return res.status(200).json({ found: false });
  return res.status(200).json({ found: true, artist, title });
}
