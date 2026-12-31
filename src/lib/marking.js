// ============================================================================
//  Marking an answer in "Five minutes today", gently (Martin, 31 Dec 2026).
//
//  The phone writes down what it heard as ordinary words, and it often
//  mishears a learner: it swaps sounds that are close in Polish, joins or
//  splits words and loses the short ones. So a spoken word is compared by its
//  sound, a word counts if any of the phone's guesses has it, short words
//  weigh little, and most of a phrase is enough. "near" is an answer partly
//  there: it isn't asked again today, only sooner than a right one.
//  A typed answer is compared by its letters. Pure functions.
// ============================================================================
import { compareWord, fold, tokens } from "./practice.js";

const RIGHT = 0.6, NEAR = 0.3;

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = a[i - 1] === b[j - 1] ? row[j - 1] : 1 + Math.min(row[j - 1], row[j], next[j - 1]);
    row = next;
  }
  return row[b.length];
}
/** The least distance of `a` to any stretch of `b`. */
function within(a, b) {
  let row = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = a[i - 1] === b[j - 1] ? row[j - 1] : 1 + Math.min(row[j - 1], row[j], next[j - 1]);
    row = next;
  }
  return Math.min(...row);
}

// Sounds a learner, or the phone, easily takes for one another are written the same.
const POLISH = [[/ch/g, "h"], [/rz|dz|dż|dź|ż|ź/g, "z"], [/sz|ś/g, "s"], [/cz|ć/g, "c"], [/ó/g, "u"], [/ą/g, "on"], [/ę/g, "en"], [/([szcn])i(?=[aeou])/g, "$1"],
  [/m/g, "n"], [/w|v/g, "f"], [/b/g, "p"], [/d/g, "t"], [/g/g, "k"], [/z/g, "s"], [/y|j/g, "i"]];
export function sound(word, language) {
  let s = (word || "").normalize("NFC").toLowerCase();
  if (language === "Polish") for (const [from, to] of POLISH) s = s.replace(from, to);
  return fold(s).replace(/(.)\1+/g, "$1");
}

const slips = (n) => (n >= 9 ? 3 : n >= 6 ? 2 : n >= 4 ? 1 : 0);
const short = (w) => [...w].length <= 3;
const CREDIT = { exact: 1, diacritic: 1, close: 1, near: 0.5, missing: 0 };

function typeOf(target, heard, language, spoken) {
  const same = compareWord(target, heard);
  if (same !== "wrong") return same;
  const [a, b] = spoken ? [sound(target, language), sound(heard, language)] : [fold(target), fold(heard)];
  const n = Math.max(a.length, b.length), d = distance(a, b);
  if (d <= slips(n)) return spoken ? "close" : "near";
  return spoken && n >= 4 && d <= 0.4 * n ? "near" : "missing";
}

/** Each target word's best match in one guess, keeping the order of the words. */
function align(T, H, language, spoken) {
  const type = T.map((t) => H.map((h) => typeOf(t, h, language, spoken)));
  const worth = (i, j) => CREDIT[type[i][j]] + (type[i][j] === "exact" ? 0.01 : 0);
  const best = Array.from({ length: T.length + 1 }, () => new Array(H.length + 1).fill(0));
  for (let i = T.length - 1; i >= 0; i--) for (let j = H.length - 1; j >= 0; j--)
    best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], worth(i, j) && worth(i, j) + best[i + 1][j + 1]);
  const out = T.map(() => ({ type: "missing" }));
  for (let i = 0, j = 0; i < T.length && j < H.length;) {
    if (worth(i, j) && best[i][j] === worth(i, j) + best[i + 1][j + 1]) { out[i] = { type: type[i][j], heard: H[j] }; i++; j++; }
    else if (best[i][j] === best[i + 1][j]) i++; else j++;
  }
  if (spoken) { // words run together or broken up
    const whole = sound(H.join(""), language);
    T.forEach((t, i) => { const k = sound(t, language); if (CREDIT[out[i].type] < 1 && k.length >= 4 && within(k, whole) <= (k.length >= 7 ? 1 : 0)) out[i] = { type: "close" }; });
  }
  return out;
}

/**
 * Mark an answer. `guesses`: what the phone may have heard, best first, or the one text typed.
 * → { right, near, marks: [{ w, type }], n, total, given, exact }, or null when nothing was said.
 */
export function judge(item, guesses, spoken = true) {
  const heard = guesses.filter((g) => tokens(g).length);
  let best = null;
  for (const target of new Set(item.accept.filter(Boolean))) {
    const T = tokens(target);
    if (!T.length || !heard.length) continue;
    const weigh = T.map((w) => (short(w) ? 0.4 : 1)), all = weigh.reduce((a, b) => a + b, 0);
    const value = (marks) => marks.reduce((s, m, i) => s + weigh[i] * CREDIT[m.type], 0) / all;
    const tries = heard.map((g) => ({ given: g, marks: align(T, tokens(g), item.language, spoken) }));
    const top = tries.reduce((a, b) => (value(b.marks) > value(a.marks) ? b : a));
    const marks = T.map((w, i) => ({ w, ...tries.map((x) => x.marks[i]).reduce((a, b) => (CREDIT[b.type] > CREDIT[a.type] || b.type === "exact" ? b : a)) }));
    const v = value(marks), n = marks.filter((m) => CREDIT[m.type] === 1).length;
    const exact = marks.every((m) => m.type === "exact") && tokens(top.given).length === T.length;
    const r = { right: v >= RIGHT, near: v < RIGHT && v >= NEAR, marks, n, total: T.length, given: top.given, exact, v };
    if (!best || r.v > best.v || (r.v === best.v && r.exact && !best.exact)) best = r;
  }
  return best;
}
