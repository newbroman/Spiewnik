// ============================================================================
//  "Identify a song playing nearby" (served at /api/recognize)
//
//  Sends a short recording to AudD (https://docs.audd.io) on the USER'S OWN
//  token (saved in Settings through /api/keys; Martin, 23 Dec 2026). Users
//  without their own token get a free trial of TRIAL_LIMIT identifications in
//  total (not per month) on the shared token AUDD_API_TOKEN (Martin, 23 Dec
//  2026: "2 or 3 to test the feature"), counted in public.usage under kind
//  "audd_trial" and charged only after AudD answers. If the counter can't be
//  read the trial fails CLOSED. Neither the audio nor any token is logged or
//  stored here.
//
//  GET  -> { own: boolean, trialLeft: number }   so the app can ask for a key
//          BEFORE recording when nothing is left.
//
//  CONTRACT — POST, JSON body, Authorization: Bearer <supabase token>
//    { audio: base64, mime?: string }
//    -> 200 { found: true, artist, title }
//    -> 200 { found: false }                       nothing recognised
//    -> 200 { found: false, error }                "invalid_key" | "audd_error" | "unavailable"
//    -> 400 no audio  ·  413 too_large  ·  401 not signed in
//    -> 403 { error: "own_key_required", service: "AudD" }
// ============================================================================

import { ALLOW_HEADERS, getUser, passphraseOk } from "./_auth.js";
import { mediaKeys, NEED_KEY } from "./_ownkeys.js";
import { readUsage, consumeUsage } from "./_supa.js";

export const TRIAL_LIMIT = 3;
export const KIND_AUDD_TRIAL = "audd_trial";

// Which token to use: the user's own, else the shared one while trial lasts.
// -> { status, token?, trial?, user?, trialLeft }
async function pickToken(req) {
  const mk = await mediaKeys(req, { audd: true });
  if (!mk.ok) return { status: 401 };
  if (mk.audd) return { status: 200, token: mk.audd, trial: false, trialLeft: 0, own: true };
  if (passphraseOk(req)) return { status: 403, trialLeft: 0 };   // legacy mode: env token comes through mk.audd
  const shared = process.env.AUDD_API_TOKEN || "";
  if (!shared) return { status: 403, trialLeft: 0 };
  const user = await getUser(req);
  if (!user) return { status: 401 };
  let used;
  try { used = (await readUsage(user, KIND_AUDD_TRIAL, { allTime: true }))[KIND_AUDD_TRIAL] || 0; }
  catch { return { status: 503, trialLeft: 0 }; }
  const left = Math.max(0, TRIAL_LIMIT - used);
  if (!left) return { status: 403, trialLeft: 0 };
  return { status: 200, token: shared, trial: true, user, trialLeft: left, own: false };
}

export const config = { maxDuration: 30, api: { bodyParser: { sizeLimit: "2mb" } } };

// 10 s of compressed audio is around 200 KB; this leaves plenty of room.
export const MAX_AUDIO_B64 = 1.5 * 1024 * 1024;

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", ALLOW_HEADERS);
  if (req.method === "OPTIONS") return res.status(204).end();
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "POST" && req.method !== "GET") return res.status(405).json({ error: "GET or POST only" });

  const pick = await pickToken(req);
  if (pick.status === 401) return res.status(401).json({ error: "Unauthorized" });
  if (req.method === "GET") {
    return res.status(200).json({ own: !!pick.own, trialLeft: pick.status === 200 && pick.trial ? pick.trialLeft : 0 });
  }
  if (pick.status === 503) return res.status(503).json({ error: "unavailable" });
  if (pick.status !== 200) return res.status(403).json(NEED_KEY("AudD"));

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  const audio = body && typeof body.audio === "string" ? body.audio : "";
  if (!audio) return res.status(400).json({ error: "No audio." });
  if (audio.length > MAX_AUDIO_B64) return res.status(413).json({ error: "too_large" });
  const buf = Buffer.from(audio, "base64");
  if (!buf.length) return res.status(400).json({ error: "Empty audio." });

  const mime = String((body && body.mime) || "").includes("mp4") ? "audio/mp4" : "audio/webm";
  const fd = new FormData();
  fd.append("api_token", pick.token);
  fd.append("file", new Blob([buf], { type: mime }), mime === "audio/mp4" ? "clip.mp4" : "clip.webm");

  let j;
  try {
    const r = await fetch("https://api.audd.io/", { method: "POST", body: fd });
    j = await r.json();
  } catch {
    return res.status(200).json({ found: false, error: "unavailable" });
  }
  // A trial use is spent once AudD has answered, found or not (AudD counts it).
  if (pick.trial && j && j.status === "success") {
    try { await consumeUsage(pick.user, KIND_AUDD_TRIAL, 1); } catch (e) { console.log("recognize: trial charge failed"); }
  }
  if (!j || j.status !== "success") {
    const code = Number(j && j.error && j.error.error_code) || 0;
    console.log("recognize: AudD error", code);   // the code only
    // A bad shared token is our fault, not the user's key: report it as an AudD error.
    return res.status(200).json({ found: false, error: (code === 900 || code === 901) && !pick.trial ? "invalid_key" : "audd_error" });
  }
  const hit = j.result && !Array.isArray(j.result) ? j.result : null;
  const artist = String((hit && hit.artist) || "").trim();
  const title = String((hit && hit.title) || "").trim();
  const extra = pick.trial ? { trialLeft: Math.max(0, pick.trialLeft - 1) } : {};
  if (!title) return res.status(200).json({ found: false, ...extra });
  return res.status(200).json({ found: true, artist, title, ...extra });
}
