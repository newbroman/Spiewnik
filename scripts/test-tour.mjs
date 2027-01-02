// The welcome tour's rules (src/lib/tour.js) and its words. node scripts/test-tour.mjs
import assert from "node:assert/strict";
import { STEPS, after, moved, opensItself, place } from "../src/lib/tour.js";
import { UI } from "../src/i18n.js";
import { demoSongRow } from "../src/lib/demoSong.js";
let n = 0; const test = (name, f) => { f(); n++; console.log("ok  - " + name); };

test("the steps in order, the setup last; without a song it goes on to adding one", () => {
  const setup = ["setup", "lang", "deepl", "openai", "youtube", "spotify", "help"];
  const walk = (song) => { const w = []; for (let id = "song"; id; id = after(id, song)) w.push(id); return w; };
  assert.deepEqual(walk(true), ["song", "line", "practice", "daily", "add", ...setup]);
  assert.deepEqual(walk(false), ["song", "add", ...setup]); assert.equal(STEPS.length, 12);
});
test("doing the thing moves it on; elsewhere it waits", () => {
  assert.equal(moved("song", "reader", true), "line"); assert.equal(moved("song", "reader", false), "song");
  assert.equal(moved("practice", "practice", true), "practice"); assert.equal(moved("practice", "list", true), "daily");
  assert.equal(moved("setup", "settings", false), "lang"); assert.equal(moved("openai", "settings", false), "openai"); assert.equal(moved("openai", "list", false), null); assert.equal(moved("help", "help", false), null);
});
test("by itself only for somebody new, once", () => {
  const fresh = { seen: false, called: false, view: "list", songs: 0 };
  assert.ok(opensItself(fresh));
  for (const x of [{ seen: true }, { called: true }, { view: "add" }, { songs: 3 }]) assert.ok(!opensItself({ ...fresh, ...x }));
});
test("the card keeps clear of what it points at", () => {
  const room = { left: 12, top: 12, right: 378, bottom: 832 }, at = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h });
  assert.equal(place(room, at(20, 100, 300, 50), 320, 130, 12).side, "below");
  assert.equal(place(room, at(20, 780, 300, 50), 320, 130, 12).side, "above");
  assert.equal(place({ ...room, right: 900, bottom: 340 }, at(20, 60, 200, 250), 320, 130, 12).side, "right");
  const p = place(room, at(0, 0, 390, 844), 320, 130, 12); assert.equal(p.side, "over"); assert.ok(p.top >= 12 && p.top + 130 <= 832);
  assert.ok(place(room, null, 320, 130, 12).top > 600);
});
test("every word is there in all 20 languages", () => {
  const keys = Object.keys(UI.English).filter((k) => /^tour/.test(k)).concat("help"); assert.equal(keys.length, 19);
  assert.equal(Object.keys(UI).length, 20);
  for (const [l, d] of Object.entries(UI)) for (const k of keys) {
    assert.ok(d[k], `${l}: ${k}`); if (l !== "English") assert.notEqual(d[k], UI.English[k], `${l}: ${k} is English`);
    assert.deepEqual((d[k].match(/\{\w+\}/g) || []).sort(), (UI.English[k].match(/\{\w+\}/g) || []).sort(), `${l}: ${k}`);
  }
});
test("the sample song has a first verse and refrain in every language, line for line", () => {
  for (const l of Object.keys(UI)) {
    const r = demoSongRow(l, 1), pl = r.pl.split("\n"), en = r.en.split("\n");
    assert.equal(en.length, pl.length, l); assert.ok(r.title_en, l);
    for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 15, 16, 43]) assert.ok(en[i], `${l}: line ${i}`);
    pl.forEach((x, i) => { if (!x) assert.equal(en[i], "", l); });
  }
});
console.log(`\n${n} tests passed`);
