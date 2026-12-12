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
//    { op: "set", service: "openai", key: string }   empty key = remove
//    -> 200 { ok: true, service, hasKey: boolean }
//    -> 400 { error: "invalid_key", message }  ·  400 unknown service
//    -> 401 not signed in  ·  502 the service couldn't check the key
//    -> 503 { error: "store_unavailable" } (e.g. migration 003 not applied)
//
//  Services: "openai" (stage B). YouTube and Spotify follow in stage C.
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

  const key = String(body.key == null ? "" : body.key).trim();
  if (key) {
    if (!svc.looksLike(key)) return res.status(400).json({ error: "invalid_key", message: `That doesn't look like a${/^[AEIOU]/.test(svc.name) ? "n" : ""} ${svc.name} key.` });
    const verdict = await svc.check(key);
    if (verdict === "invalid") return res.status(400).json({ error: "invalid_key", message: `${svc.name} rejected that key. Check you copied the whole key.` });
    if (verdict !== "ok") return res.status(502).json({ error: "service_unavailable", message: `Couldn't reach ${svc.name} to check the key. Try again.` });
  }

  try {
    const saved = await rpc(user, "set_user_key", { p_kind: svc.kind, p_key: key || null });
    return res.status(200).json({ ok: true, service, hasKey: !!saved });
  } catch (e) {
    console.log("keys: save failed", e && e.message, e && e.detail);
    return res.status(503).json({ error: "store_unavailable", message: "Couldn't save the key right now." });
  }
}
