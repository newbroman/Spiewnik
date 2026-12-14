// ============================================================================
//  Shared per-user monthly cap for the OpenAI-backed features.
//
//  WHY THIS EXISTS
//  ---------------
//  The OpenAI features (voice transcription, song suggestions, emoji
//  illustration, lyric tidy, lyric extraction, auto-find, word gloss) all run
//  on ONE shared key the operator pays for. Per-call costs are tiny, so this is
//  NOT a quota people are meant to feel — it is an anti-abuse ceiling that
//  stops a runaway loop or a malicious account from running up the bill.
//
//  HOW IT WORKS (server-owned)
//  ---------------------------
//  The counter lives in public.usage (kind = "ai", month = 'YYYY-MM' UTC),
//  which users can read but not write. Before the work we read this month's
//  total and refuse at AI_LIMIT; AFTER the OpenAI work succeeds the handler
//  calls charge(), which runs public.consume_usage('ai', 1) with the user's
//  own JWT. Failed calls never burn allowance.
//
//  Concurrent requests can each pass the check before either is charged, so a
//  user can overshoot the ceiling by a handful of calls. That's acceptable for
//  an anti-abuse cap.
//
//  If the usage table can't be read (migration not applied, Supabase down) the
//  gate fails CLOSED with 503, so the shared key is never left uncapped.
//
//  OWN KEY (12 Dec 2026, Martin: rely on users' own keys)
//  -------------------------------------------------------
//  A user who has saved their own OpenAI key (public.get_user_key('openai'),
//  migration 003) runs on that key. Everyone else gets a small free trial on
//  the shared key (AI_LIMIT a month).
//
//  OWN-KEY SAFETY CEILING (14 Dec 2026, Martin: 1,000 a month)
//  ------------------------------------------------------------
//  Own-key calls are counted under kind "ai_own" and refused at OWN_AI_LIMIT,
//  so a bug or a stuck loop can't run up the user's own OpenAI bill. This one
//  fails OPEN if the usage store can't be read: it's the user's key, and their
//  own OpenAI budget limit is the real backstop.
// ============================================================================

import { getUser, passphraseOk } from "./_auth.js";
import { rpc, readUsage, consumeUsage, KIND_AI } from "./_supa.js";

// Free trial on the shared key, per user per month (Martin, 12 Dec 2026: 50).
export const AI_LIMIT = 50;
// Safety ceiling on a user's OWN key, per month (Martin, 14 Dec 2026: 1,000).
export const OWN_AI_LIMIT = 1000;
export const KIND_AI_OWN = "ai_own";

// The user's own OpenAI key, or null. If the lookup fails (migration 003 not
// applied yet, Supabase hiccup) we treat it as "no own key": the user then
// falls back to the capped trial, which never leaves the shared key uncapped.
export async function ownOpenAIKey(user) {
  try {
    const k = await rpc(user, "get_user_key", { p_kind: "openai" });
    return typeof k === "string" && k.trim() ? k.trim() : null;
  } catch (e) {
    console.log("gateAI: own key lookup failed", e && e.message);
    return null;
  }
}

// Current AI usage for a signed-in user (for the usage op in translate.js).
export async function aiUsage(user) {
  const u = await readUsage(user, KIND_AI);
  return { used: u[KIND_AI], limit: AI_LIMIT };
}

// ----------------------------------------------------------------------------
//  Gate an OpenAI-backed request.
//
//  Returns one of:
//    { status: 401 }                       — not signed in (and no passphrase)
//    { status: 429, limit, used }          — monthly ceiling reached
//    { status: 503 }                       — usage store unavailable
//    { ok: true, charge, used, limit }     — allowed; call charge() on success
//    { status: 429, own: true, limit, used } — own-key safety ceiling reached
//    { ok: true, own: true, key, charge }  — the user's own key: use `key`,
//                                            charge() counts toward OWN_AI_LIMIT
//
//  The legacy passphrase (single-user mode) is uncapped: charge is a no-op.
// ----------------------------------------------------------------------------
export async function gateAI(req) {
  if (passphraseOk(req)) {
    return { ok: true, charge: async () => null, used: null, limit: null };
  }

  const user = await getUser(req);
  if (!user) return { status: 401 };

  const own = await ownOpenAIKey(user);
  if (own) {
    let used = 0;
    try {
      used = (await readUsage(user, KIND_AI_OWN))[KIND_AI_OWN] || 0;
    } catch (e) {
      console.log("gateAI: own-key usage read failed", e && e.message);
    }
    if (used >= OWN_AI_LIMIT) return { status: 429, own: true, limit: OWN_AI_LIMIT, used };
    return { ok: true, own: true, key: own, charge: chargeFor(user, KIND_AI_OWN), used, limit: OWN_AI_LIMIT, user };
  }

  let used;
  try {
    used = (await readUsage(user, KIND_AI))[KIND_AI];
  } catch (e) {
    console.log("gateAI: usage read failed", e && e.message);
    return { status: 503 };
  }
  if (used >= AI_LIMIT) return { status: 429, limit: AI_LIMIT, used };

  return { ok: true, charge: chargeFor(user, KIND_AI), used, limit: AI_LIMIT, user };
}

// Call ONLY after the OpenAI work has succeeded. Best effort: a failed charge
// is logged, never turned into an error for a request that worked.
function chargeFor(user, kind) {
  return async () => {
    try {
      return await consumeUsage(user, kind, 1);
    } catch (e) {
      console.log("gateAI: charge failed", e && e.message);
      return null;
    }
  };
}
