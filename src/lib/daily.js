// ============================================================================
//  "Five minutes today": which words and lines come up, and how an answer is
//  judged. Pure functions only, so they run under plain node for tests.
//
//  Words are the ones saved to Vocab; lines are translated lines of the
//  user's own songs, long ones in phrases of about four words (phrases.js).
//  Something new is heard and repeated first, then asked
//  from its meaning. A missed one comes back at the end of the round.
//  A second round on the same day never starts again with the same items
//  (Martin, 30 Dec 2026): what was met or answered today stays out unless it
//  was missed.
// ============================================================================
import { matching, phrases } from "./phrases.js";
import { SPLIT_RE } from "./util.js";
import { fold, grade, lowerExact, tokens } from "./practice.js";
import { endOfDay, isDue, isStale, localDay, sortQueue } from "./srs.js";

const ROUND = 8, MIN_NEW = 3, MAX_NEW = 5;

/** Saved words share the line_progress table: song_id "vocab:<id>", line 0. */
export const vocabRowId = (id) => "vocab:" + id;
/** So do the phrases of a long line: song_id "<song>#<n>", and the line's own number. */
export const partRowId = (songId, n) => songId + "#" + n;
export const rowKey = (songId, idx) => songId + "|" + idx;

/** The meaning to ask with: the first sense, without notes in brackets, which often quote the answer. */
export function cueOf(gloss) {
  let s = gloss || "", t;
  while ((t = s.replace(/\s*[(（[][^()（）[\]]*[)）\]]/g, "")) !== s) s = t;
  return s.split(/[;；。\n]/)[0].replace(/^[\s,.]+|[\s,.]+$/g, "") || (gloss || "").trim();
}

/** `line` cut around `word`: ["Zostaw mi ", "światło", " w oknie"], or null when the word isn't there or is all there is. */
export function around(line, word) {
  const s = (line || "").normalize("NFC").trim(), w = (word || "").normalize("NFC").trim();
  if (!w) return null;
  const m = new RegExp("(?<![\\p{L}\\p{M}])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\p{L}\\p{M}])", "iu").exec(s);
  if (!m || tokens(s).length < 2) return null;
  return [s.slice(0, m.index), m[0], s.slice(m.index + m[0].length)];
}

/** Everything that could come up, new things in the order they should be met. */
export function buildPool({ songs = [], vocab = [], recent = [] }) {
  const byId = new Map(songs.map((s) => [String(s.id), s]));
  const words = vocab.filter((v) => v.word && v.gloss && fold(v.gloss) !== fold(v.word)).map((v) => {
    const song = byId.get(String(v.song_id));
    return {
      kind: "word", key: rowKey(vocabRowId(v.id), 0), songId: vocabRowId(v.id), idx: 0, pl: v.word.trim(), accept: [v.word, v.lemma],
      cue: cueOf(v.gloss), line: v.line || "", title: song ? song.title : "", language: v.language || (song && song.language) || "", fit: true,
    };
  });
  const rank = new Map(recent.map((id, i) => [String(id), i]));
  const place = (s) => rank.get(String(s.id)) ?? recent.length;
  const lines = [...songs].sort((a, b) => place(a) - place(b)).flatMap((s) => {
    const en = (s.en || "").split(SPLIT_RE);
    return (s.pl || "").split(SPLIT_RE).map((raw, idx) => {
      const pl = raw.trim(), cue = (en[idx] || "").trim(), t = tokens(pl).map(fold);
      if (!pl || !cue || fold(cue) === fold(pl)) return [];
      const id = String(s.id), whole = rowKey(id, idx), fit = new Set(t).size > 1 && !/^[[(]/.test(pl);
      const one = { kind: "line", idx, whole, line: "", title: s.title || "", language: s.language || "" };
      const pieces = phrases(pl, s.language);
      if (pieces.length === 1) return [{ ...one, key: whole, songId: id, pl, accept: [pl], cue, fit }];
      const cues = matching(pieces, cue);
      return pieces.map((p, n) => ({
        ...one, key: rowKey(partRowId(id, n), idx), songId: partRowId(id, n), pl: p, accept: [p], cue: cues ? cues[n] : cue,
        ctx: [pieces.slice(0, n).join(" ") + (n ? " " : ""), p, (n < pieces.length - 1 ? " " : "") + pieces.slice(n + 1).join(" ")],
        fit: fit && new Set(tokens(p).map(fold)).size > 1,
      }));
    }).flat();
  });
  return { words, lines };
}

/**
 * The next round: what is due (missed ones first), then something new, two words to each line while both last.
 * The phrases of one line are met together, in order.
 * `rows` are line_progress rows; `seen` holds the keys met or answered today on this device.
 */
export function pickRound({ words, lines }, rows, seen = new Set(), now = new Date()) {
  const items = new Map([...words, ...lines].map((i) => [i.key, i]));
  const known = new Map();
  for (const r of rows) {
    const i = items.get(rowKey(String(r.song_id), r.line_idx));
    if (i && !isStale(r, i.pl)) known.set(i.key, r);
  }
  // A long line marked "known" in the song (Study mode) isn't taught again in phrases
  const mastered = new Set(rows.filter((r) => r.state === "known").map((r) => rowKey(String(r.song_id), r.line_idx)));
  const today = localDay(now), until = endOfDay(now);
  const texts = new Set(); // a chorus comes up once
  const once = (i) => { const f = tokens(i.pl).map(fold).join(" "); if (texts.has(f)) return false; texts.add(f); return true; };

  const due = sortQueue([...known].filter(([key, r]) => {
    const doneToday = seen.has(key) || (r.updated_at && localDay(new Date(r.updated_at)) === today);
    return isDue(r, doneToday ? now : until);
  }).map(([key, r]) => ({ ...r, key }))).map((r) => items.get(r.key)).filter(once).slice(0, ROUND - MIN_NEW);
  for (const key of known.keys()) once(items.get(key));

  const fresh = (list) => list.filter((i) => i.fit && !known.has(i.key) && !(i.ctx && mastered.has(i.whole)) && !seen.has(i.key) && once(i));
  const w = fresh(words), l = fresh(lines), want = Math.min(MAX_NEW, ROUND - due.length), news = [];
  for (let run = 0; news.length < want && (w.length || l.length);) {
    if (w.length && (run < 2 || !l.length)) { news.push(w.shift()); run++; continue; }
    const { whole } = l[0]; run = 0;
    while (news.length < want && l.length && l[0].whole === whole) news.push(l.shift());
  }
  return [...due.map((item) => ({ item, fresh: false, row: known.get(item.key) })), ...news.map((item) => ({ item, fresh: true, row: null }))];
}

/** What is left after the first turn: a new one is asked later, a missed one comes back once. */
export function afterTurn(turns, known) {
  const [t, ...rest] = turns;
  if (t.fresh) return [...rest, { ...t, fresh: false }];
  return known || t.back ? rest : [...rest, { ...t, back: true }];
}

/** The grade for the scheduler. Said right only after a hint, a second try or an earlier miss is not yet "known". */
export const gradeFor = (known, helped, back) => (!known ? "again" : helped || back ? "shaky" : "known");

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = a[i - 1] === b[j - 1] ? row[j - 1] : 1 + Math.min(row[j - 1], row[j], next[j - 1]);
    row = next;
  }
  return row[b.length];
}
// Speech recognition often mishears an ending.
const slip = (a, b) => { const n = Math.max(a.length, b.length); return n >= 4 && distance(fold(a), fold(b)) <= (n >= 7 ? 2 : 1); };

function judgeOne(target, given, spoken) {
  const marks = [];
  // Between two matching words stand the missing and the extra ones: pair those that are a slip apart.
  let lost = [], added = [];
  const flush = () => {
    for (const m of lost) {
      const at = spoken ? added.findIndex((x) => slip(m.w, x.w)) : -1;
      marks.push(at < 0 ? m : { w: m.w, type: "close", heard: added.splice(at, 1)[0].w });
    }
    lost = []; added = [];
  };
  for (const m of grade(target, given).marks) {
    if (m.type === "missing") lost.push(m); else if (m.type === "extra") added.push(m); else { flush(); marks.push(m); }
  }
  flush();
  const n = marks.filter((m) => m.type !== "missing").length;
  return { marks, n, total: marks.length, right: marks.length > 0 && n / marks.length >= 0.75, given, exact: lowerExact(tokens(target).join(" ")) === lowerExact(tokens(given).join(" ")) };
}

/** Judge an answer. `guesses`: what the recogniser may have heard, or the one text typed. The best guess counts. */
export function judge(item, guesses, spoken = true) {
  let best = null;
  for (const target of new Set(item.accept.filter(Boolean)))
    for (const g of guesses) {
      if (!tokens(g).length) continue;
      const r = judgeOne(target, g, spoken), score = (x) => (x.right ? 10 : 0) + x.n / Math.max(1, x.total) + (x.exact ? 1 : 0);
      if (!best || score(r) > score(best)) best = r;
    }
  return best;
}

// ---- what was met today, on this device ------------------------------------------
const KEY = "spiewnik.daily.v1";
export function loadToday(now = new Date()) {
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && v.day === localDay(now)) return { seen: new Set(v.seen), done: !!v.done }; } catch {}
  return { seen: new Set(), done: false };
}
export function saveToday({ key, done }, now = new Date()) {
  const t = loadToday(now);
  if (key) t.seen.add(key);
  try { localStorage.setItem(KEY, JSON.stringify({ day: localDay(now), seen: [...t.seen], done: done || t.done })); } catch {}
}
