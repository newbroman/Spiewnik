import { apiHeaders } from "../supabase.js";

// ---- Client side of /api/keys: users' own service keys ----------------------
// Save (or, with "", remove) the user's own key for a service: "openai",
// "youtube" or "audd" take a string; "spotify" takes { id, secret }. The server checks
// the key with the service first and never sends it back.
// Resolves to { ok:true, hasKey } or { ok:false, error }.
export async function setOwnKey(service, key) {
  const payload = key && typeof key === "object" ? { id: key.id || "", secret: key.secret || "" } : { key: key || "" };
  try {
    const r = await fetch("/api/keys", {
      method: "POST", headers: { "Content-Type": "application/json", ...apiHeaders() },
      body: JSON.stringify({ op: "set", service, ...payload }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j && j.ok) return { ok: true, hasKey: !!j.hasKey };
    return { ok: false, error: (j && (j.message || j.error)) || "HTTP " + r.status };
  } catch (e) { return { ok: false, error: e.message || "network" }; }
}

