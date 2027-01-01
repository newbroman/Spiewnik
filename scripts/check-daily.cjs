// Browser check of "Five minutes today", inside a stand-in for the Android app (its voice and its ear) and in a plain browser.
// Needs `npx vite preview --port 4174` running. node scripts/check-daily.cjs   (PORT, SHOTS=<folder> for pictures)
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const BASE = "http://localhost:" + (process.env.PORT || 4174), SHOTS = process.env.SHOTS;
const user = { id: "u1", aud: "authenticated", email: "t@example.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const jwt = [{ alg: "none" }, { sub: "u1", exp: 4102444800 }].map((o) => Buffer.from(JSON.stringify(o)).toString("base64url")).join(".") + ".x";
const sess = { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "r", user };
const pl = ["Zostaw mi światło w oknie", "Nad jeziorem śpi mgła", "Wracam do domu", "Dobry wieczór wam", "Cicho pada śnieg", "Idę przez zimowy las", "Dzwoni stary zegar", "Ktoś otwiera drzwi"];
const en = ["Leave a light in the window for me", "Mist sleeps on the lake", "I am going home", "Good evening to you", "Snow is falling quietly", "I walk through the winter forest", "An old clock is chiming", "Someone opens the door"];
const songs = [{ id: "s1", language: "Polish", artist: "Test", title: "Światło w oknie", album: "Album", pl: pl.join("\n"), en: en.join("\n"), position: 1, updated_at: "2026-01-01T00:00:00Z" }];
const vocab = [["światło", "light (światło, n.)", 0], ["mgła", "mist", 1], ["domu", "home", 2], ["śnieg", "snow", 4], ["las", "forest", 5], ["zegar", "clock", 6]]
  .map(([word, gloss, l], i) => ({ id: i + 1, user_id: "u1", word, lemma: word, gloss, song_id: "s1", line: pl[l], language: "Polish", created_at: "2026-01-01T00:00:00Z" }));

async function open(b, { app = "2.0.6", db = [], words = vocab, library = songs } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: "block", reducedMotion: "reduce" });
  const p = await ctx.newPage(); p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => { throw e; });
  await p.addInitScript(([s, app]) => {
    localStorage.setItem("sb-dojbhuzdgzkbvvdzxmqw-auth-token", s); localStorage.setItem("spiewnik-tour-v1", "1");
    if (!app) return;
    window.calls = []; window.hear = null; // what the ear says next: a list, or an error's name
    const known = ["speak", "speakStop", ...(app >= "2.0.5" ? ["listen", "listenFinish", "listenCancel"] : [])];
    window.SpiewnikApp = { postMessage(d) {
      const { id, m, a } = JSON.parse(d); window.calls.push([m, ...a]);
      const answer = (o) => setTimeout(() => window.SpiewnikApp.onmessage({ data: JSON.stringify({ id, ...o }) }), 30);
      if (m === "listen" && app >= "2.0.6" && a.length > 1) window.SpiewnikApp.onmessage({ data: JSON.stringify({ id, ev: "ready" }) });
      if (!known.includes(m)) answer({ ok: false, err: "NotSupportedError" });
      else if (m === "listen" && window.hear === "wait") window.open1 = () => answer({ ok: false, err: "cancelled" });
      else if (m === "listenCancel") { answer({ ok: true, v: null }); window.open1?.(); }
      else if (m === "listen") answer(typeof window.hear === "string" ? { ok: false, err: window.hear } : { ok: true, v: window.hear });
      else answer({ ok: true, v: null });
    } };
  }, [JSON.stringify(sess), app]);
  await p.route(/supabase\.co/, (r) => {
    const u = r.request().url(), get = r.request().method() === "GET";
    if (u.includes("/auth/v1/user")) return r.fulfill({ json: user });
    if (u.includes("/rest/v1/songs")) return r.fulfill({ json: get ? library : [] });
    if (u.includes("/rest/v1/vocab")) return r.fulfill({ json: words });
    if (u.includes("/rest/v1/profiles")) return r.fulfill({ json: [{ target_lang: "English" }] });
    if (u.includes("/rest/v1/line_progress") && !get) {
      const row = r.request().postDataJSON(), i = db.findIndex((x) => x.song_id === row.song_id && x.line_idx === row.line_idx);
      if (i < 0) db.push(row); else db[i] = row;
      return r.fulfill({ status: 201, json: [] });
    }
    return r.fulfill({ json: u.includes("/rest/v1/line_progress") ? db : [] });
  });
  await p.route(/\/api\//, (r) => r.fulfill({ json: {} }));
  await p.goto(BASE + "/"); await p.locator(".dailycard button:enabled").waitFor();
  return { ctx, p, db };
}
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}.png` }); };
const main = (p) => p.locator(".daily .pracline").innerText().then((s) => s.trim());
const foot = (p, n) => p.locator(".dailyfoot button", { hasText: n }).click();
const say = async (p, heard) => { await p.evaluate((h) => { window.hear = h; }, heard); await p.locator(".daily .pracbtns button", { hasText: /Say it/ }).click(); };
const polish = (cue) => (vocab.find((v) => v.gloss.startsWith(cue)) || {}).word || pl[en.indexOf(cue)];
const meet = async (p) => { const met = []; while (!(await p.locator(".dailyask").count())) { met.push(await main(p)); await foot(p, "Go on"); } return met; };

(async () => {
  const b = await chromium.launch(); let n = 0;
  const test = async (name, f) => { await f(); n++; console.log("ok  - " + name); };
  try {
    const { ctx, p, db } = await open(b); let first;
    await test("the first page offers a round", async () => { assert.match(await p.locator(".dailycard p").innerText(), /^5 new/); await shot(p, "1-home"); });
    await test("nothing is spoken until a tap; then the next new word is read aloud, and nothing is saved", async () => {
      await p.locator(".dailycard button").click(); assert.equal(await main(p), "światło");
      const spoken = () => p.evaluate(() => window.calls.filter((c) => c[0] === "speak"));
      await p.waitForTimeout(300); assert.deepEqual(await spoken(), []);
      await p.locator(".daily .pracbtns button").first().click(); assert.deepEqual(await spoken(), [["speak", "światło", "pl-PL", 0.75]]);
      await shot(p, "2-new"); await say(p, ["światło"]); await p.getByText("Correct!").waitFor();
      first = await meet(p); assert.equal(first.length, 5); assert.equal(db.length, 0);
      assert.deepEqual((await spoken()).map((c) => c[1]), first);
    });
    await test("Listen stops the microphone before the phone speaks", async () => {
      const q = await open(b); await q.p.locator(".dailycard button").click(); await say(q.p, "wait"); await q.p.getByText("Speak now").first().waitFor();
      await q.p.locator(".daily .pracbtns button").first().click(); await q.p.locator(".daily .pracbtns button", { hasText: "Say it" }).waitFor();
      const did = (await q.p.evaluate(() => window.calls.map((c) => c[0]))).filter((m) => /^listen|^speak$/.test(m));
      assert.deepEqual(did, ["listen", "listenCancel", "speak"]); await say(q.p, ["światło"]); await q.p.getByText("Correct!").waitFor(); await q.ctx.close();
    });
    await test("Say it again marks the new try, and the old mark goes away", async () => {
      const { p: q, ctx: c } = await open(b); await q.locator(".dailycard button").click();
      const gone = async () => { assert.equal(await q.getByText("Correct!").count(), 0); assert.equal(await q.locator(".daily .wok, .daily .wmiss").count(), 0); };
      await say(q, ["światło"]); await q.getByText("Correct!").waitFor(); await q.getByText("Heard: “światło”").waitFor(); await shot(q, "9-again");
      await say(q, "wait"); await gone(); await q.locator(".daily .pracbtns button").first().click();
      await say(q, "silence"); await q.getByText("I didn’t hear anything").waitFor(); await gone();
      await say(q, ["dom"]); await q.getByText("Heard: “dom”").waitFor(); assert.equal(await q.locator(".daily .wmiss").count(), 1);
      await say(q, ["światło"]); await q.getByText("Correct!").waitFor(); await c.close();
    });
    await test("from memory: only the meaning and the line with a gap", async () => {
      assert.equal(await main(p), "light"); const all = await p.locator(".daily").innerText();
      assert.ok(!/światło/i.test(all)); await shot(p, "3-memory");
    });
    await test("said right: known, due tomorrow", async () => {
      await say(p, ["światła", "światło"]); await p.getByText("Correct!").waitFor(); await foot(p, "Go on");
      await p.waitForFunction(() => !document.querySelector(".daily .pracline").innerText.includes("światło"));
      assert.deepEqual([db[0].song_id, db[0].state, db[0].interval_days], ["vocab:1", "known", 1]);
    });
    await test("said wrong: marked, and it comes back at the end", async () => {
      const cue = await main(p); await say(p, ["zupełnie nie"]); await p.getByText("The phone heard something else.").waitFor(); await shot(p, "4-wrong");
      await foot(p, "Go on"); assert.notEqual(await main(p), cue);
      await foot(p, "Show answer"); await foot(p, "I knew it");
      await p.locator(".daily .pracbtns button", { hasText: "Type it" }).click();
      await p.locator(".clozeinput").fill(polish(await main(p)).toUpperCase()); await p.locator(".clozeform button").click(); await p.getByText("Correct!").waitFor(); await foot(p, "Go on");
      await say(p, "silence"); await p.getByText("I didn’t hear anything").waitFor(); await shot(p, "5-silence");
      await say(p, [polish(await main(p))]); await p.getByText("Correct!").waitFor(); await foot(p, "Go on");
      assert.equal(await main(p), cue); await say(p, [polish(cue)]); await p.getByText("Correct!").waitFor(); await foot(p, "Go on");
      await p.getByText("4 of 5 right first time").waitFor(); await shot(p, "6-end");
      assert.equal(db.length, 5); assert.equal(db[1].state, "shaky");
    });
    await test("a second round on the same day has none of the first", async () => {
      await foot(p, "Another round"); await p.locator(".daily .pracline").waitFor(); const second = await meet(p);
      assert.equal(second.length, 5); for (const x of second) assert.ok(!first.includes(x), x);
      await p.goBack(); await p.locator(".dailycard").getByText("Done for today.").waitFor();
    });
    await ctx.close();
    await test("a long line comes in phrases; three quick taps play it at a third", async () => {
      const library = [{ ...songs[0], title: "Przykład", pl: "Wieczorem wracam sama do domu przez ciemny las", en: "In the evening I walk home alone through a dark wood" }];
      const o = await open(b, { words: [], library }); await o.p.locator(".dailycard button").click();
      assert.equal(await main(o.p), "Wieczorem wracam sama"); await shot(o.p, "7-phrase");
      await o.p.evaluate(() => { const x = [...document.querySelectorAll(".daily .pracbtns button")][0]; x.click(); x.click(); x.click(); });
      assert.deepEqual(await o.p.evaluate(() => window.calls.filter((c) => c[0] === "speak").map((c) => c[3])), [0.75, 0.5, 0.33]);
      await foot(o.p, "Go on"); await foot(o.p, "Go on"); await o.p.getByText("Say the missing part in Polish").waitFor(); await shot(o.p, "8-part");
      assert.ok(!(await o.p.locator(".daily").innerText()).includes("Wieczorem"));
      await say(o.p, ["wieczorem wracam sama"]); await o.p.getByText("Correct!").waitFor(); await foot(o.p, "Go on");
      await say(o.p, ["do domu przez ciemny las"]); await o.p.getByText("Correct!").waitFor(); await foot(o.p, "Go on");
      await o.p.getByText("Well done!").waitFor(); assert.deepEqual(o.db.map((r) => [r.song_id, r.line_idx]), [["s1#0", 0], ["s1#1", 0]]); await o.ctx.close();
    });
    await test("an older app or a browser that can't hear offers typing", async () => {
      for (const app of ["2.0.4", null]) {
        const o = await open(b, { app }); await o.p.addInitScript(() => {}); await o.p.evaluate(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; window.SpeechRecognition = window.webkitSpeechRecognition = undefined; });
        await o.p.locator(".dailycard button").click(); await meet(o.p); await say(o.p, []);
        await o.p.getByText("Type your answer.").waitFor(); assert.equal(await o.p.locator(".clozeinput").count(), 1); await o.ctx.close();
      }
    });
    console.log(`\n${n} checks passed`);
  } finally { await b.close(); }
})().catch((e) => { console.error("FAIL -", e.message.slice(0, 1200)); process.exit(1); });
