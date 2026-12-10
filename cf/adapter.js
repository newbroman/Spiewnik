// ============================================================================
//  Runs the Vercel-style /api handlers (handler(req, res)) as Cloudflare Pages
//  Functions. Each functions/api/<name>.js is a one-line wrapper around the
//  matching api/<name>.js, so the API has one source of truth.
//
//  Provides what the handlers use: req.method / headers / query / url / body
//  (JSON parsed when the request is JSON) and res.status().json() / .end(),
//  res.setHeader(), res.statusCode. Env vars and secrets from the Pages
//  project are copied into process.env before each call.
// ============================================================================

const MAX_BODY = 9 * 1024 * 1024;

export function adapt(handler) {
  return async (context) => {
    const { request, env } = context;
    if (typeof process !== "undefined" && process.env) {
      for (const [k, v] of Object.entries(env || {})) if (typeof v === "string") process.env[k] = v;
    }
    const url = new URL(request.url);
    const headers = {};
    request.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
    const query = {};
    for (const [k, v] of url.searchParams) query[k] = k in query ? [].concat(query[k], v) : v;

    let body;
    if (request.method !== "GET" && request.method !== "HEAD") {
      const len = Number(request.headers.get("content-length") || 0);
      if (len > MAX_BODY) return Response.json({ error: "too_large" }, { status: 413 });
      const text = await request.text();
      const ct = headers["content-type"] || "";
      if (/json/i.test(ct) && text) { try { body = JSON.parse(text); } catch { return Response.json({ error: "Bad JSON body." }, { status: 400 }); } }
      else body = text;
    }

    const req = { method: request.method, headers, query, url: url.pathname + url.search, body };

    let done; const finished = new Promise((r) => { done = r; });
    const out = { status: 200, headers: new Headers(), body: null };
    const res = {
      get statusCode() { return out.status; },
      set statusCode(v) { out.status = v; },
      setHeader(k, v) { out.headers.set(k, Array.isArray(v) ? v.join(", ") : String(v)); return res; },
      getHeader(k) { return out.headers.get(k); },
      status(code) { out.status = code; return res; },
      json(obj) {
        if (!out.headers.has("content-type")) out.headers.set("content-type", "application/json; charset=utf-8");
        out.body = JSON.stringify(obj); done(); return res;
      },
      send(data) {
        if (data != null && typeof data === "object" && !(data instanceof Uint8Array)) return res.json(data);
        out.body = data == null ? null : data; done(); return res;
      },
      end(data) { if (data != null) out.body = data; done(); return res; },
    };

    try {
      await Promise.race([Promise.resolve(handler(req, res)).then(() => done()), finished]);
    } catch (e) {
      console.error("handler error", e && e.stack || e);
      if (out.body == null) return Response.json({ error: "Server error." }, { status: 500 });
    }
    await finished;
    return new Response(out.status === 204 || out.status === 304 ? null : out.body, { status: out.status, headers: out.headers });
  };
}
