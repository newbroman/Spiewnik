// Browser check of the welcome tour at phone size, with a stand-in for the server.
// Needs `npx vite preview --port 4174`. node scripts/check-tour.cjs   Optional: PORT, WIDTH, HEIGHT, UI=Polish, ZOOM=2 (large text), SHOTS=<folder>, ONLY=<part of a name>.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const E = process.env, BASE = "http://localhost:" + (E.PORT || 4174), UI = E.UI || "English", SHOTS = E.SHOTS;
const size = { width: Number(E.WIDTH || 390), height: Number(E.HEIGHT || 844) };
const user = { id: "u1", aud: "authenticated", email: "t@example.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const jwt = [{ alg: "none" }, { sub: "u1", exp: 4102444800 }].map((o) => Buffer.from(JSON.stringify(o)).toString("base64url")).join(".") + ".x";
const sess = { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "r", user };
const mine = { id: "s1", language: "Polish", artist: "Test", title: "Pierwsza", album: "", pl: "Raz dwa trzy\nCztery pięć", en: "One two three\nFour five", position: 1, updated_at: "2026-01-01T00:00:00Z" };

async function open(b, { songs = [], seen = false, path = "/" } = {}) {
  const ctx = await b.newContext({ viewport: size, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: "block", reducedMotion: "reduce" });
  const p = await ctx.newPage(); p.setDefaultTimeout(5000); p.on("pageerror", (e) => { throw e; });
  await p.addInitScript(([s, seen]) => { localStorage.setItem("sb-dojbhuzdgzkbvvdzxmqw-auth-token", s); if (seen) localStorage.setItem("spiewnik-tour-v1", "1"); }, [JSON.stringify(sess), seen]);
  if (E.ZOOM) await p.addInitScript((z) => { addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = `.tourcard p{font-size:${15.5 * z}px!important}.tournav button,.tournav span{font-size:${14 * z}px!important}`; document.head.append(s); }); }, Number(E.ZOOM));
  const lib = [...songs];
  await p.route(/supabase\.co/, (r) => {
    const q = r.request(), u = q.url();
    if (u.includes("/auth/v1/user")) return r.fulfill({ json: user });
    if (u.includes("/rest/v1/profiles")) return r.fulfill({ json: { target_lang: UI } });
    if (u.includes("/rest/v1/songs")) {
      if (q.method() === "POST") { const d = q.postDataJSON(), row = { id: "s9", updated_at: "2026-01-01T00:00:00Z", ...(Array.isArray(d) ? d[0] : d) }; lib.push(row); return r.fulfill({ status: 201, json: row }); }
      return r.fulfill({ json: lib });
    }
    return r.fulfill({ json: [] });
  });
  await p.route(/\/api\//, (r) => r.fulfill({ json: {} }));
  await p.goto(BASE + path); await p.locator(".top, .rbar").first().waitFor();
  return { ctx, p };
}
const card = (p) => p.locator(".tourcard"), number = (p) => card(p).locator("span").innerText().then((s) => Number(s.match(/\d+/)[0]));
const press = (p, which) => card(p).locator("button")[which]().click();
const off = async (p) => { await p.waitForTimeout(400); assert.equal(await card(p).count(), 0); assert.equal(await p.locator(".tourring").count(), 0); };
// On the screen, its buttons too, not over the control; the ring is round something
async function good(p, n) {
  await p.waitForFunction((n) => document.querySelector(".tourcard span")?.textContent.match(/\d+/)[0] === String(n) && document.querySelector(".tourring"), n).catch(async (e) => {
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/tour-${UI}-${size.width}-failed.png` });
    throw new Error(`step ${n}: ` + JSON.stringify(await p.evaluate(() => ({ card: document.querySelector(".tourcard")?.innerText, ring: !!document.querySelector(".tourring"), y: scrollY }))) + e.message);
  }); await p.waitForTimeout(350);
  const m = await p.evaluate(() => {
    const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    return { c: box(document.querySelector(".tourcard")), r: box(document.querySelector(".tourring")), b: [...document.querySelectorAll(".tourcard button")].map(box), f: document.activeElement.className, w: [innerWidth, innerHeight] };
  });
  for (const x of [m.c, ...m.b]) assert.ok(x[0] >= 0 && x[1] >= 0 && x[2] <= m.w[0] + 0.5 && x[3] <= m.w[1] + 0.5, `step ${n} off the screen: ${x}`);
  for (const x of m.b) assert.ok(x[3] - x[1] >= 43.5 && x[2] - x[0] >= 43.5, `step ${n} small button`);
  const over = Math.min(m.c[2], m.r[2]) - Math.max(m.c[0], m.r[0]) > 1 && Math.min(m.c[3], m.r[3]) - Math.max(m.c[1], m.r[1]) > 1;
  assert.ok(!over, `step ${n} covers its control`); assert.equal(m.f, "tourcard");
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/tour-${UI}-${n}.png` });
}

const tests = {
  async "a new person: adds the sample, then every step"(b) {
    const { ctx, p } = await open(b); await good(p, 1);
    await p.locator(".samplebtn").click(); await p.locator(".slinebtn").first().waitFor(); await p.waitForTimeout(3200); await good(p, 2);
    await p.locator(".slinebtn").first().click(); assert.equal(await p.locator(".sline.open").count(), 1); assert.equal(await number(p), 2);
    for (const n of [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) { await press(p, "last"); await good(p, n); }
    assert.equal(await card(p).locator("button").count(), 1); await press(p, "last"); await off(p); assert.ok(await p.locator(".setlang").count());
    await p.goBack(); await p.locator(".dailycard").waitFor();
    await p.reload(); await p.locator(".top").waitFor(); await off(p); await ctx.close();
  },
  async "without a song it goes on to adding one"(b) { const { ctx, p } = await open(b); await good(p, 1); await press(p, "last"); await good(p, 5); await ctx.close(); },
  async "Back on the phone ends it and leaves the screen"(b) {
    const { ctx, p } = await open(b); await good(p, 1); await p.goBack(); await off(p); assert.ok(await p.locator(".samplebtn").count());
    await p.evaluate(() => localStorage.removeItem("spiewnik-tour-v1")); await p.reload(); await good(p, 1);
    await p.locator(".samplebtn").click(); await good(p, 2); await p.goBack(); await off(p); assert.ok(await p.locator(".slinebtn").count());
    await p.goBack(); await p.locator(".dailycard").waitFor(); await ctx.close();
  },
  async "the app's own arrow goes back, and the tour goes on"(b) {
    const { ctx, p } = await open(b); await good(p, 1); await p.locator(".samplebtn").click(); await good(p, 2); await p.locator(".rbar button").first().click(); await good(p, 4);
    await p.locator(".dailycard button").click(); await p.locator(".daily .pracline").waitFor(); await off(p);
    await p.goBack(); await good(p, 4); await p.keyboard.press("Escape"); await off(p); await ctx.close();
  },
  async "the setup: Settings opens it, Back ends it there, the app's arrow ends it on the list"(b) {
    for (const how of ["phone", "arrow"]) {
      const { ctx, p } = await open(b); await good(p, 1); await press(p, "last"); await good(p, 5); await press(p, "last"); await good(p, 6);
      await p.locator(".topact").click(); await good(p, 7);
      if (how === "phone") { await p.goBack(); await off(p); assert.ok(await p.locator(".setlang").count()); await p.goBack(); await p.locator(".samplebtn").waitFor(); }
      else { await p.locator(".rbar button").first().click(); await p.locator(".samplebtn").waitFor(); await off(p); assert.equal(await p.evaluate(() => history.state.depth), 0); }
      await ctx.close();
    }
  },
  async "Skip ends it"(b) { const { ctx, p } = await open(b); await good(p, 1); await press(p, "first"); await off(p); assert.equal(await p.evaluate(() => history.state.depth), 0); await ctx.close(); },
  async "somebody with songs is left alone, and finds it first in Help"(b) {
    const { ctx, p } = await open(b, { songs: [mine] }); await p.locator(".dailycard").waitFor(); await off(p);
    await p.locator(".topact").click(); await p.locator(".acctbtns button").nth(1).click();
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/tour-${UI}-help.png` });
    await p.locator(".editor button").first().click(); await good(p, 1);
    for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) { await press(p, "last"); await good(p, n); } await ctx.close();
  },
  async "a shared link does not start it"(b) { const { ctx, p } = await open(b, { path: "/share?text=abc" }); await off(p); await ctx.close(); },
};
(async () => {
  const b = await chromium.launch(); let bad = 0;
  await Promise.all(Object.entries(tests).filter(([n]) => n.includes(E.ONLY || "")).map(([n, f]) => f(b).then(() => console.log("ok  - " + n), (e) => { bad++; console.log(`FAIL - ${n}: ${String(e.message).slice(0, 400)}`); })));
  await b.close(); console.log(`\n${size.width}x${size.height}, ${UI}: ${bad} failed`); process.exit(bad ? 1 : 0);
})();
