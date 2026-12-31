// "Five minutes today": node scripts/test-daily.mjs
import assert from "node:assert/strict";
import { afterTurn, around, buildPool, cueOf, gradeFor, pickRound } from "../src/lib/daily.js";
import { judge, sound } from "../src/lib/marking.js";
import { matching, phrases } from "../src/lib/phrases.js";
import { schedule } from "../src/lib/srs.js";

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log("ok  -", name); } catch (e) { console.error("FAIL -", name); throw e; } };
const now = new Date(2026, 11, 30, 9), later = new Date(2026, 11, 30, 18), tomorrow = new Date(2026, 11, 31, 8);
const lines = ["Zostaw mi światło w oknie", "Nad jeziorem śpi mgła", "La la la", "[Refren]", "Wracam do domu", "Nad jeziorem śpi mgła", "Bez tłumaczenia", "Raz dwa trzy cztery pięć sześć siedem osiem dziewięć"];
const songs = [{ id: "s1", title: "Pierwsza", language: "Polish", pl: lines.join("\n"), en: "Leave a light in the window for me\nMist sleeps on the lake\nLa la la\n[Chorus]\nI am going home\nMist sleeps on the lake\n\nOne to nine" },
  { id: "s2", title: "Druga", language: "Polish", pl: "Dobry wieczór wam", en: "Good evening to you" }];
const vocab = [["światło", "light (światło, n.); lamp"], ["mgła", "mist"], ["dom", "house"], ["okno", "window"]].map(([word, gloss], i) => ({ id: i + 1, word, lemma: word, gloss, song_id: "s1", line: lines[0], language: "Polish" }));
const pool = buildPool({ songs, vocab, recent: [] });
const row = (key, grade, at, prev) => { const [song_id, i] = key.split("|"); const item = [...pool.words, ...pool.lines].find((x) => x.key === key); return { song_id, line_idx: +i, line_text: item.pl, updated_at: at.toISOString(), ...schedule(prev, grade, at) }; };
const keys = (r) => r.map((t) => t.item.key);

test("the meaning asked with leaves out notes and further senses", () => {
  assert.equal(cueOf("light (światło, n.); lamp"), "light");
  assert.equal(cueOf("(archaic)"), "(archaic)");
});
test("a line is cut around its word, whole words only", () => {
  assert.deepEqual(around("Zostaw mi światło w oknie", "Światło"), ["Zostaw mi ", "światło", " w oknie"]);
  assert.equal(around("Światłocień pada", "światło"), null);
  assert.equal(around("światło", "światło"), null);
});
test("a first round has new words and lines, two to one, and nothing unfit", () => {
  const r = pickRound(pool, [], new Set(), now);
  assert.deepEqual(keys(r), ["vocab:1|0", "vocab:2|0", "s1|0", "vocab:3|0", "vocab:4|0"]);
  const only = pickRound({ words: [], lines: pool.lines }, [], new Set(), now);
  assert.deepEqual(keys(only), ["s1|0", "s1|1", "s1|4", "s1#0|7", "s1#1|7"]);   // the chorus once, no la la la, no heading, the long line in phrases
});
test("a long line is cut into phrases of about four words, at its own pauses", () => {
  const cut = (s) => phrases(s, "Polish").join(" | ");
  assert.equal(cut("raz dwa trzy cztery pięć sześć siedem osiem"), "raz dwa trzy cztery | pięć sześć siedem osiem");
  assert.equal(cut("Zostaw mi światło w oknie"), "Zostaw mi światło w oknie");
  assert.equal(cut("Nie rzucim ziemi, skąd nasz ród"), "Nie rzucim ziemi, | skąd nasz ród");
  assert.equal(cut("Co nam obca przemoc wzięła, szablą odbierzemy"), "Co nam obca przemoc wzięła, | szablą odbierzemy");
  assert.equal(cut("Wieczorem wracam sama do domu przez ciemny las"), "Wieczorem wracam sama | do domu przez ciemny las");
  for (let n = 6; n < 40; n++) { const p = phrases(Array(n).fill("słowo").join(" "), "Polish"); assert.ok(p.every((x) => { const k = x.split(" ").length; return k >= 2 && k <= 5; }), n + ""); }
});
test("each phrase gets its own meaning only where both lines pause alike", () => {
  const p = phrases("Jeszcze Polska nie zginęła, kiedy my żyjemy", "Polish");
  assert.deepEqual(matching(p, "Poland has not yet perished, so long as we live"), ["Poland has not yet perished,", "so long as we live"]);
  assert.equal(matching(p, "Poland has not perished while we live"), null);
  const parts = buildPool({ songs: [{ id: "x", language: "Polish", pl: "Wieczorem wracam sama do domu przez ciemny las", en: "In the evening I walk home alone through a dark wood" }] }).lines;
  assert.deepEqual(parts.map((i) => [i.key, i.cue]), [["x#0|0", "In the evening I walk home alone through a dark wood"], ["x#1|0", "In the evening I walk home alone through a dark wood"]]);
  assert.deepEqual(parts[1].ctx, ["Wieczorem wracam sama ", "do domu przez ciemny las", ""]);
});
test("a long line known in the song is not taught again in phrases", () => {
  const r = pickRound({ words: [], lines: pool.lines }, [{ song_id: "s1", line_idx: 7, line_text: lines[7], state: "known", due_at: tomorrow.toISOString() }], new Set(), now);
  assert.ok(!keys(r).some((k) => k.includes("#")));
});
test("the song opened last comes first", () => assert.equal(buildPool({ songs, vocab: [], recent: ["s2"] }).lines[0].songId, "s2"));
test("a second round on the same day starts with others", () => {
  const first = pickRound(pool, [], new Set(), now);
  const again = keys(pickRound(pool, [], new Set(keys(first)), later));                        // met, not yet answered
  const rows = first.map((t) => row(t.item.key, "known", now));
  const other = keys(pickRound(pool, rows, new Set(), later));                                  // answered, on another device
  for (const k of keys(first)) assert.ok(!again.includes(k) && !other.includes(k));
  assert.ok(again.length && other.length);
});
test("a missed one may come back the same day; a known one tomorrow", () => {
  const rows = [row("vocab:1|0", "again", now), row("vocab:2|0", "known", now)];
  assert.equal(keys(pickRound(pool, rows, new Set(["vocab:1|0", "vocab:2|0"]), later))[0], "vocab:1|0");
  const t = pickRound(pool, rows, new Set(), tomorrow);
  assert.deepEqual(keys(t).slice(0, 2), ["vocab:1|0", "vocab:2|0"]);
  assert.ok(!t[0].fresh && t[2].fresh);
});
test("five due at most, with three new; an edited line is new again", () => {
  const all = [...pool.words, pool.lines[0], pool.lines[1]].map((i) => row(i.key, "known", new Date(2026, 11, 1)));
  const r = pickRound(pool, all, new Set(), now);
  assert.equal(r.filter((t) => !t.fresh).length, 5);
  const old = { ...row("s1|0", "known", now), line_text: "inny wers" };
  assert.ok(pickRound({ words: [], lines: pool.lines }, [old], new Set(), now).some((t) => t.item.key === "s1|0" && t.fresh));
});
test("met, then asked; a missed one comes back once", () => {
  const item = pool.words[0]; let q = [{ item, fresh: true }, { item: pool.words[1], fresh: false }];
  q = afterTurn(q, true); assert.deepEqual(q.map((t) => [t.item.pl, t.fresh]), [["mgła", false], ["światło", false]]);
  q = afterTurn(q, false); assert.equal(q[1].back, true);
  q = afterTurn(afterTurn(q, true), false); assert.equal(q.length, 0);
  assert.deepEqual([gradeFor(true, false, false), gradeFor(true, true, false), gradeFor(true, false, true), gradeFor(false, false, false)], ["known", "shaky", "shaky", "again"]);
});
const said = (pl, ...heard) => { const r = judge({ language: "Polish", accept: [pl] }, heard); return r.right ? "right" : r.near ? "near" : "wrong"; };
test("speech is marked by its sound, and most of a phrase is enough", () => {
  assert.equal(sound("Rzeka", "Polish"), sound("żeka", "Polish"));
  for (const x of [["do domu przez ciemny las", "do domu psy ciemny las"], ["Zostaw mi światło w oknie", "zostań mi światła w okno"], ["Nie rzucim ziemi", "nie żucim ziemię"],
    ["kiedy my żyjemy", "kiedy moja mama", "kiedy mi żyjemy"], ["Bóg się rodzi", "buk sie rodzi"], ["niebo", "nie bo"], ["światło", "to jest światła"]]) assert.equal(said(...x), "right", x + "");
  for (const x of [["pluł nam w twarz", "plują nam twarz"], ["ziemia", "zima"]]) assert.equal(said(...x), "near", x + "");
});
test("another answer is still wrong", () => {
  for (const x of [["okno", "kino"], ["światło", "okno"], ["do domu przez ciemny las", "siedzi stary rybak"], ["Zostaw mi światło w oknie", "nie wiem"], ["Zostaw mi światło", "Leave me a light"]]) assert.equal(said(...x), "wrong", x + "");
  assert.equal(judge(pool.words[0], [""]), null);
});
test("the words of all guesses count together", () => assert.equal(judge({ language: "Polish", accept: ["Wieczorem wracam sama"] }, ["wieczorem raz dwa", "nic wracam sama"]).n, 3));
test("typing: accents forgiven, a wrong ending is nearly right", () => {
  assert.ok(judge(pool.words[0], ["swiatlo"], false).right);
  const r = judge(pool.words[0], ["światła"], false); assert.ok(!r.right && r.near);
});
console.log(`\n${passed} tests passed`);
