// Browser check of the main screens at phone size: every field has a name, every control is at least 44px, text and
// placeholders reach their contrast (4.5:1, large text 3:1), nothing is wider than the screen, messages are announced.
// Needs `npx vite preview --port 4174` running. node scripts/check-accessibility.cjs
// Optional: PORT=4175, WIDTH=320, UI=Polish (the app's language), SHOTS=<folder> (saves a picture of each screen).
const { chromium } = require("playwright");
const BASE = "http://localhost:" + (process.env.PORT || 4174);
const WIDTH = Number(process.env.WIDTH || 390), UI = process.env.UI || "English", SHOTS = process.env.SHOTS;
const user = { id: "u1", aud: "authenticated", email: "t@example.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const jwt = [{ alg: "none" }, { sub: "u1", exp: 4102444800 }].map((o) => Buffer.from(JSON.stringify(o)).toString("base64url")).join(".") + ".x";
const sess = { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "r", user };
const song = (id, title, x = {}) => ({ id, language: "Polish", artist: "Test", title, album: "Album", pl: "Raz dwa trzy\nCztery pięć", en: "One two three\nFour five", position: 1, updated_at: "2026-01-01T00:00:00Z", ...x });
const rows = [song("s1", "Pierwsza"), song("s2", "Druga"), song("s3", "Trzecia", { artist: "Inny", pl: "", en: "" })];

async function open(b, { signedIn = true, tour = false, lang = UI, songs = rows } = {}) {
  const ctx = await b.newContext({ viewport: { width: WIDTH, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: "block", reducedMotion: "reduce" });
  const p = await ctx.newPage(); p.setDefaultTimeout(5000);
  await p.addInitScript(([s, done]) => { if (s) localStorage.setItem("sb-dojbhuzdgzkbvvdzxmqw-auth-token", s); if (done) localStorage.setItem("spiewnik-tour-v1", "1"); }, [signedIn && JSON.stringify(sess), !tour]);
  await p.route(/supabase\.co/, (r) => {
    const u = r.request().url();
    if (u.includes("/auth/v1/user")) return r.fulfill({ json: user });
    if (u.includes("/rest/v1/songs")) return r.request().method() === "GET" ? r.fulfill({ json: songs }) : r.fulfill({ json: [] });
    if (u.includes("/rest/v1/profiles")) return r.fulfill({ json: lang ? { target_lang: lang } : [] });
    return r.fulfill({ json: [] });
  });
  await p.route(/\/api\//, (r) => r.fulfill({ json: {} }));
  await p.goto(BASE + "/"); await p.waitForTimeout(900);
  return { ctx, p };
}

// Runs in the page. Returns the problems on the screen as it is now.
function audit() {
  const rgba = (s) => {
    const n = (s.match(/-?[\d.]+/g) || []).map(Number);
    return s.startsWith("color(") ? [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1] : [n[0], n[1], n[2], n[3] ?? 1];
  };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
  // Every background the element may sit on: a gradient counts with each of its colours.
  const grounds = (e) => {
    if (!e) return [[26, 33, 48, 1]];
    const s = getComputedStyle(e), c = rgba(s.backgroundColor);
    const stops = (s.backgroundImage.match(/(rgba?|color)\([^)]*\)/g) || []).map(rgba);
    // The page's own glow is centred above the screen: what shows at the very top is 23% of the way to the night colour.
    if (e.classList.contains("kl-root")) return [[35, 45, 68, 1], [26, 33, 48, 1]];
    if (stops.length) return stops.flatMap((g) => (g[3] === 1 ? [g] : grounds(e.parentElement).map((u) => over(g, u))));
    return c[3] === 1 ? [c] : grounds(e.parentElement).map((u) => over(c, u));
  };
  const label = (e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === "string" ? "." + e.className.trim().replace(/\s+/g, ".") : ""} "${(e.innerText || e.placeholder || "").trim().slice(0, 30)}"`;
  const out = { names: [], small: [], contrast: [], wide: [] };
  for (const e of document.querySelectorAll("input,select,textarea")) {
    if (!seen(e)) continue;
    if (!e.labels?.length && !e.getAttribute("aria-label") && !e.getAttribute("aria-labelledby")) out.names.push(label(e));
  }
  for (const e of document.querySelectorAll("button,a[href],input,select,textarea,[role=button],[role=menuitem]")) {
    if (!seen(e) || e.closest("label") || (e.tagName === "A" && getComputedStyle(e).display === "inline")) continue;
    const r = e.getBoundingClientRect();
    if (r.height < 43.5 || r.width < 43.5) out.small.push(`${label(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  const test = (e, colour, size, bold, what) => {
    let alpha = 1; for (let n = e; n; n = n.parentElement) alpha *= Number(getComputedStyle(n).opacity);
    const worst = Math.min(...grounds(e).map((g) => { const c = [...colour]; c[3] *= alpha; return ratio(over(c, g), g); }));
    if (worst < (size >= 24 || (bold && size >= 18.66) ? 3 : 4.5) - 0.005) out.contrast.push(`${what} ${worst.toFixed(2)}`);
  };
  for (const e of document.querySelectorAll("body *")) {
    if (!seen(e) || e.closest("option,:disabled,[aria-hidden=true],svg")) continue;
    const s = getComputedStyle(e);
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) test(e, rgba(s.color), parseFloat(s.fontSize), Number(s.fontWeight) >= 700, label(e));
    if (e.placeholder && !e.value) { const q = getComputedStyle(e, "::placeholder"), c = rgba(q.color); c[3] *= Number(q.opacity); test(e, c, parseFloat(s.fontSize), false, "placeholder of " + label(e)); }
  }
  if (document.documentElement.scrollWidth > innerWidth) out.wide.push(`page ${document.documentElement.scrollWidth}px of ${innerWidth}px`);
  return out;
}

const total = { names: 0, small: 0, contrast: 0, wide: 0, ran: 0 };
const fail = (kind, msg) => { total[kind]++; console.log(`FAIL - ${msg}`); };
async function screen(p, name) {
  await p.waitForTimeout(250);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name.replace(/\W+/g, "-")}.png` });
  const r = await p.evaluate(audit); let bad = 0;
  for (const [kind, list] of Object.entries(r)) for (const x of new Set(list)) { bad++; fail(kind, `${name}: ${kind}: ${x}`); }
  if (!bad) console.log(`ok  - ${name}`);
}

const openSong = async (p) => { await p.locator(".artbtn", { hasText: "Test" }).click(); await p.locator("button.song", { hasText: "Pierwsza" }).click(); await p.locator(".rtool").first().waitFor(); };
const tool = (p, fromEnd) => p.locator(".rtools .rtool").nth(-fromEnd).click(); // … · Practice · Edit · More
const cases = {
  async library(b) {
    const { ctx, p } = await open(b);
    await screen(p, "library");
    await p.locator(".libsearch input").fill("dwa"); await screen(p, "library search"); await p.locator(".libsearchx").click();
    await p.locator(".dailycard button").click(); await screen(p, "five minutes: something new");
    for (let i = 0; i < 9 && !(await p.locator(".dailyask").count()); i++) await p.locator(".dailyfoot button").last().click();
    await screen(p, "five minutes: from memory");
    await p.locator(".daily .pracbtns button").last().click(); await p.locator(".daily .clozeinput").fill("raz"); await screen(p, "five minutes: typing");
    await p.locator(".daily .clozeform button").click(); await screen(p, "five minutes: marked"); await p.goBack();
    await p.locator(".learnlink").nth(0).click(); await screen(p, "review"); await p.goBack();
    await p.locator(".learnlink").nth(1).click(); await screen(p, "vocabulary"); await p.goBack();
    await p.locator(".artbtn", { hasText: "Test" }).click(); await screen(p, "artist");
    await p.locator(".songdel").first().click(); await screen(p, "delete asks"); await ctx.close();
  },
  async add(b) {
    const { ctx, p } = await open(b);
    await p.locator(".addtop .add").click(); await screen(p, "add song");
    await p.locator(".manuallink").last().click(); await screen(p, "add by hand"); await ctx.close();
  },
  async settings(b) {
    const { ctx, p } = await open(b);
    await p.locator(".topact").click(); await screen(p, "settings");
    await p.locator(".acctbtns button").nth(1).click(); await screen(p, "help"); await p.goBack();
    await p.locator(".acctbtns button").nth(0).click(); await screen(p, "feedback choice");
    await p.locator(".chooseopt").first().click(); await screen(p, "feedback"); await ctx.close();
  },
  async song(b) {
    const { ctx, p } = await open(b);
    await openSong(p); await screen(p, "reader");
    await p.locator(".rtool").nth(0).click(); await screen(p, "reader with translation");
    await tool(p, 1); await screen(p, "reader more"); await ctx.close();
  },
  async practice(b) {
    const { ctx, p } = await open(b);
    await openSong(p); await tool(p, 3); await screen(p, "practice");
    await p.locator(".practabs button").nth(1).click(); await screen(p, "practice missing word"); await ctx.close();
  },
  async edit(b) {
    const { ctx, p } = await open(b);
    await openSong(p); await tool(p, 2); await screen(p, "editor");
    const toast = p.locator(".kl-toast"), live = async () => (await toast.getAttribute("role")) === "status" || (await toast.getAttribute("aria-live")) === "polite";
    if (await live()) console.log("ok  - messages are announced"); else fail("names", "messages are not announced");
    await ctx.close();
  },
  async start(b) {
    const a = await open(b, { signedIn: false }); await screen(a.p, "sign in");
    await a.p.locator(".demobtn").click(); await screen(a.p, "sample song"); await a.ctx.close();
    const w = await open(b, { lang: null, songs: [] }); await screen(w.p, "first language"); await w.ctx.close();
    const e = await open(b, { songs: [] }); await screen(e.p, "empty library"); await e.ctx.close();
    const t = await open(b, { tour: true, songs: [] }); await t.p.locator(".tourcard").waitFor(); await screen(t.p, "tour"); await t.ctx.close();
  },
};
(async () => {
  const b = await chromium.launch();
  await Promise.all(Object.entries(cases).map(([n, c]) => c(b).catch((e) => fail("ran", `${n} did not run: ${String(e).slice(0, 300)}`))));
  await b.close();
  console.log(`\n${WIDTH}px, ${UI}: ${total.names} without a name, ${total.small} too small, ${total.contrast} too faint, ${total.wide} too wide, ${total.ran} not run`);
  process.exit(Object.values(total).some(Boolean) ? 1 : 0);
})();
