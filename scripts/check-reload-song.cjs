// Browser check: reloading with a song open reopens the song (?song=<id>), with and without a saved offline copy, on a slow or
// unreachable server; an unknown song stays in the library; leaving the library first is not overridden.
// Needs `npx vite preview --port 4174` running. node scripts/check-reload-song.cjs
const { chromium } = require("playwright");
const BASE = "http://localhost:4174";
const user = { id: "u1", aud: "authenticated", email: "t@example.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const jwt = [{ alg: "none" }, { sub: "u1", exp: 4102444800 }].map((o) => Buffer.from(JSON.stringify(o)).toString("base64url")).join(".") + ".x";
const sess = { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "r", user };
const song = (id, title) => ({ id, language: "Polish", artist: "Test", title, album: "", pl: "Raz\nDwa", en: "One\nTwo", position: 1, updated_at: "2026-01-01T00:00:00Z" });
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "ok " : "FAIL"} - ${name}${ok ? "" : " " + extra}`); if (!ok) failed++; };

async function open(b, { delay = 300 } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const p = await ctx.newPage(); const srv = { delay, down: false, rows: [song("s1", "Pierwsza"), song("s2", "Druga")] };
  await p.addInitScript((s) => { localStorage.setItem("sb-dojbhuzdgzkbvvdzxmqw-auth-token", s); localStorage.setItem("spiewnik-tour-v1", "1"); }, JSON.stringify(sess));
  await p.route(/supabase\.co/, async (r) => {
    const u = r.request().url();
    if (u.includes("/auth/v1/user")) return r.fulfill({ json: user });
    if (u.includes("/rest/v1/songs")) { await new Promise((d) => setTimeout(d, srv.delay)); return srv.down ? r.fulfill({ status: 500, json: { message: "down" } }) : r.fulfill({ json: srv.rows }); }
    if (u.includes("/rest/v1/profiles")) return r.fulfill({ json: { target_lang: "English" } });
    return r.fulfill({ json: [] });
  });
  await p.route(/\/api\//, (r) => r.fulfill({ json: {} }));
  return { ctx, p, srv };
}
const where = async (p) => ({ url: p.url().replace(BASE, ""), state: await p.evaluate(() => history.state) });
const settle = (p, ms = 1500) => p.waitForTimeout(ms);
const inSong = (w, id) => w.state.view === "reader" && w.state.id === id && w.url === "/?song=" + id;
const inList = (w) => w.state.view === "list" && w.url === "/";

(async () => {
  const b = await chromium.launch();
  const cases = [
    async () => {
      const { ctx, p } = await open(b);
      await p.goto(BASE + "/"); await settle(p);
      await p.locator(".artbtn").first().click(); await p.locator("button.song", { hasText: "Pierwsza" }).click({ timeout: 5000 }); await settle(p, 500);
      check("tapping a song opens it", inSong(await where(p), "s1"), JSON.stringify(await where(p)));
      await p.reload(); await settle(p);
      let w = await where(p); check("reload reopens the song", inSong(w, "s1") && await p.getByText("Raz").first().isVisible(), JSON.stringify(w));
      await p.reload(); await settle(p);
      w = await where(p); check("a second reload too", inSong(w, "s1"), JSON.stringify(w));
      await p.goBack(); await settle(p, 500);
      w = await where(p); check("Back then goes to the library", inList(w), JSON.stringify(w));
      await ctx.close();
    },
    async () => {
      const { ctx, p } = await open(b, { delay: 1500 });
      await p.goto(BASE + "/?song=s2"); await settle(p, 3000);
      const w = await where(p); check("no saved copy, slow server: opens", inSong(w, "s2"), JSON.stringify(w)); await ctx.close();
    },
    async () => {
      const { ctx, p, srv } = await open(b);
      await p.goto(BASE + "/"); await settle(p);
      srv.rows = [...srv.rows, song("s3", "Nowa")]; srv.delay = 1200;
      await p.goto(BASE + "/?song=s3"); await settle(p, 3000);
      let w = await where(p); check("song missing from the saved copy: opens when the server answers", inSong(w, "s3"), JSON.stringify(w));
      srv.down = true; srv.delay = 0;
      await p.goto(BASE + "/?song=s3"); await settle(p, 2500);
      w = await where(p); check("server failing: opens from the saved copy", inSong(w, "s3"), JSON.stringify(w)); await ctx.close();
    },
    async () => {
      const { ctx, p } = await open(b);
      await p.goto(BASE + "/?song=nope"); await settle(p);
      const w = await where(p); check("unknown song: library", inList(w), JSON.stringify(w)); await ctx.close();
    },
    async () => {
      const { ctx, p } = await open(b, { delay: 2500 });
      await p.goto(BASE + "/?song=s1"); await settle(p, 1200);
      await p.getByRole("button", { name: /settings/i }).first().click(); await settle(p, 3000);
      const w = await where(p); check("going to Settings before the songs load is not overridden", w.state.view === "settings", JSON.stringify(w)); await ctx.close();
    },
  ];
  for (const r of await Promise.allSettled(cases.map((c) => c()))) if (r.status === "rejected") check("ran", false, String(r.reason).slice(0, 300));
  await b.close();
  process.exit(failed ? 1 : 0);
})();
