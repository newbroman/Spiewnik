import { apiHeaders } from "../supabase.js";

// ---- Client side of /api/keys: users' own service keys ----------------------
// Save (or, with "", remove) the user's own key for a service ("openai" now;
// YouTube and Spotify later). The server checks the key with the service first
// and never sends it back. Resolves to { ok:true, hasKey } or { ok:false, error }.
export async function setOwnKey(service, key) {
  try {
    const r = await fetch("/api/keys", {
      method: "POST", headers: { "Content-Type": "application/json", ...apiHeaders() },
      body: JSON.stringify({ op: "set", service, key: key || "" }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j && j.ok) return { ok: true, hasKey: !!j.hasKey };
    return { ok: false, error: (j && (j.message || j.error)) || "HTTP " + r.status };
  } catch (e) { return { ok: false, error: e.message || "network" }; }
}

// Which own keys are saved, from the usage response's `keys` (migration 003).
export const hasOwn = (usage, service) => !!(usage && usage.keys && usage.keys[service]);
