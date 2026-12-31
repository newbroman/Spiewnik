// Practice → Listen (src/lib/speech.js): the app's voice, the browser's voice, and a reason whenever neither speaks.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nextTap, say, SLOW_RATES, stopSaying } from "../src/lib/speech.js";

let n = 0;
const t = async (name, f) => { await f(); n++; console.log("ok  " + name); };
const fails = (p, key) => assert.rejects(p, (e) => { assert.equal(e.message, key); return true; });

// One bridge object for the whole run, as in the app
const calls = []; let answer;
const bridge = { postMessage(s) { const m = JSON.parse(s); calls.push(m); queueMicrotask(() => bridge.onmessage({ data: JSON.stringify({ id: m.id, ...answer(m) }) })); } };
const inApp = (f) => { answer = f; calls.length = 0; globalThis.window = { SpiewnikApp: bridge }; delete globalThis.SpeechSynthesisUtterance; };
const spoken = [];
const inBrowser = (voices, act, extra = {}) => {
  spoken.length = 0;
  globalThis.SpeechSynthesisUtterance = class { constructor(x) { this.text = x; } };
  globalThis.window = { ...extra, speechSynthesis: { cancel() {}, getVoices: () => voices, speak(u) { spoken.push(u); queueMicrotask(() => act(u)); } } };
};
const PL = { lang: "pl_PL", name: "Polish" };

await t("Listen: one tap normal, two 0.75, three or more 0.5, and a pause starts again", () => {
  let s = null; const rates = [0, 300, 600, 900, 2000, 2250].map((at) => (s = nextTap(s, at)).rate);
  assert.deepEqual(rates, [1, 0.75, 0.5, 0.5, 1, 0.75]);
});
await t("Five minutes today: 0.75, then a half, then a third", () => {
  let s = null; assert.deepEqual([0, 300, 600, 900, 2000].map((at) => (s = nextTap(s, at, SLOW_RATES)).rate), [0.75, 0.5, 0.33, 0.33, 0.75]);
});
await t("app: the line, language and speed go to the app's voice", async () => {
  inApp(() => ({ ok: true, v: null }));
  await say("Dziwny jest ten świat", "pl-PL", 0.75);
  assert.equal(calls[0].m, "speak"); assert.deepEqual(calls[0].a, ["Dziwny jest ten świat", "pl-PL", 0.75]);
});
await t("app before 2.0.4: says it needs a newer version", async () => {
  inApp(() => ({ ok: false, err: "NotSupportedError" })); await fails(say("a", "pl-PL", 1), "sayOldApp");
});
await t("app: no voice, no engine, failure", async () => {
  for (const [err, key] of [["no_voice", "sayNoVoice"], ["no_engine", "sayNoVoice"], ["speech_failed", "sayFailed"]]) {
    inApp(() => ({ ok: false, err })); await fails(say("a", "pl-PL", 1), key);
  }
});
await t("app: leaving Practice stops the voice", async () => { inApp(() => ({ ok: true })); stopSaying(); assert.equal(calls[0].m, "speakStop"); });
await t("browser: speaks with the matching voice", async () => {
  inBrowser([{ lang: "en-GB" }, PL], (u) => u.onstart());
  await say("cześć", "pl-PL", 0.45);
  assert.equal(spoken[0].voice, PL); assert.equal(spoken[0].rate, 0.45); assert.equal(spoken[0].lang, "pl-PL");
});
await t("browser: a second tap that cancels the first is no fault", async () => { inBrowser([PL], (u) => u.onerror({ error: "interrupted" })); await say("a", "pl-PL", 1); });
await t("browser: reasons for silence", async () => {
  inBrowser([], (u) => u.onerror({ error: "synthesis-failed" })); await fails(say("a", "pl-PL", 1), "sayNoVoice");
  inBrowser([PL], (u) => u.onerror({ error: "audio-busy" })); await fails(say("a", "pl-PL", 1), "sayFailed");
  globalThis.window = {}; await fails(say("a", "pl-PL", 1), "sayNoBrowser");
});
await t("browser: a voice that never starts is reported", async () => { inBrowser([], () => {}); await fails(say("a", "pl-PL", 1), "sayNoVoice"); });
await t("every reason has English and Polish text", () => {
  const src = readFileSync(new URL("../src/i18n.js", import.meta.url), "utf8");
  for (const k of ["sayOldApp", "sayNoVoice", "sayFailed", "sayNoBrowser"]) assert.equal(src.split(k + ":").length - 1, 2, k);
});
console.log(n + " speech checks passed");
