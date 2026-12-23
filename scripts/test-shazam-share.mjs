// Checks for the Shazam share parser: node scripts/test-shazam-share.mjs.
// The first test is a real share from the Shazam app (Martin's phone, 23 Dec 2026);
// the others are guesses at variants of Shazam's format.
import assert from "node:assert/strict";
import { parseShazamShare as parse, isShazamUrl } from "../src/lib/shazamShare.js";
import { findMediaLink } from "../src/lib/shareList.js";

const TRACK = "https://www.shazam.com/track/552406075/blinding-lights";
let passed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log("ok  -", name); } catch (e) { console.error("FAIL -", name); throw e; } };

test("real share from the Shazam app (23 Dec 2026)", () => {
  assert.equal(parse({ text: "Na dystans by SKUBAS https://www.shazam.com/track/834467707/na-dystans?referrer=share" }), "Na dystans SKUBAS");
});
test("English sentence", () => {
  assert.equal(parse({ text: `I used Shazam to discover Blinding Lights by The Weeknd. ${TRACK}` }), "Blinding Lights The Weeknd");
  assert.equal(parse({ text: "I just used Shazam to find Stand by Me by Ben E. King. https://shz.am/t123" }), "Stand by Me Ben E. King");
});
test("similar '<Title> by <Artist>' phrasing", () => {
  assert.equal(parse({ text: `Blinding Lights by The Weeknd\n${TRACK}` }), "Blinding Lights The Weeknd");
  assert.equal(parse({ text: "Check out Dni by Zalia on Shazam", url: TRACK }), "Dni Zalia");
  assert.equal(parse({ title: "I discovered Dni by Zalia with Shazam.", text: "https://shz.am/t1" }), "Dni Zalia");
});
test("track and song URLs: words from the slug", () => {
  assert.equal(parse({ text: TRACK }), "blinding lights");
  assert.equal(parse({ url: "https://www.shazam.com/song/1488408568/blinding-lights?referrer=share" }), "blinding lights");
  assert.equal(parse({ text: "https://www.shazam.com/en-gb/track/1/zobaczysz-%C5%82%C4%85k%C4%99" }), "zobaczysz łąkę");
});
test("subject '<Title> - <Artist>'", () => {
  assert.equal(parse({ title: "Blinding Lights - The Weeknd", text: TRACK }), "Blinding Lights The Weeknd");
  assert.equal(parse({ title: "Dni – Zalia | Shazam", text: "https://shz.am/t1" }), "Dni Zalia");
});
test("non-English text with a URL uses the slug", () => {
  assert.equal(parse({ text: `Użyłem Shazam, by odkryć utwór Blinding Lights. ${TRACK}` }), "blinding lights");
  assert.equal(parse({ title: "Shazam", text: `Hör dir das an! ${TRACK}` }), "blinding lights");
});
test("garbage: the raw text without URLs", () => {
  assert.equal(parse({ text: "Shazam ???  qwerty \n https://shz.am/x" }), "Shazam ??? qwerty");
  assert.equal(parse({ text: "https://shz.am/x" }), "");
  assert.equal(parse({ title: "Shazam", text: "https://shz.am/x" }), "");
  assert.equal(parse({}), null);
});
test("not from Shazam: left to the other share handling", () => {
  assert.equal(parse({ text: "https://open.spotify.com/track/abc" }), null);
  assert.equal(parse({ text: "Dni by Zalia https://youtu.be/abc" }), null);
  assert.equal(isShazamUrl("https://notshazam.com/track/1/x"), false);
  assert.equal(isShazamUrl("https://shazam.com.evil.example/x"), false);
});
test("a shazam.com link is never a Spotify/YouTube link", () => {
  const u = TRACK + "?from=spotify.com";
  assert.ok(isShazamUrl(u));
  assert.equal(findMediaLink(u), "");
  assert.equal(findMediaLink(u, "https://youtu.be/abc"), "https://youtu.be/abc");
});
console.log(`\n${passed} passed`);
