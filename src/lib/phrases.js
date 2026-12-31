// ============================================================================
//  Cutting a song line into phrases short enough to say from memory (Martin,
//  31 Dec 2026): five words at most, about four, cut where the line itself
//  pauses if it does. Eight words make 4 + 4. Pure functions.
// ============================================================================
import { fold, tokens } from "./practice.js";

export const LONGEST = 5;
const list = (s) => new Set(s.split(" ").map(fold));
// Words that open a new clause (a good place to cut before), and words that belong to the one after them (never cut after).
const OPEN = {
  Polish: list("i a ale lecz oraz albo lub czy że żeby aby by bo gdy kiedy jak gdzie skąd dokąd aż choć więc który która które którego której których co kto niech"),
  English: list("and but or that because when while where who which if so than as until though"),
  Spanish: list("y e o pero que porque cuando donde quien si como aunque"),
  French: list("et ou mais que qui parce quand où si comme car"),
  German: list("und oder aber dass weil wenn als wo wer der die das ob denn wie"),
  Italian: list("e o ma che perché quando dove chi se come"),
  Portuguese: list("e ou mas que porque quando onde quem se como"),
};
const LEAD = {
  Polish: list("w we z ze na do o od ode po za pod nad przed przy przez dla bez u ku nie mój moja moje twój twoja twoje ten ta to tej tego tym"),
  English: list("in on at to of for from with by a an the my your his her our their this that not no into over under"),
  Spanish: list("en de a con por para sin el la los las un una mi tu su no al del"),
  French: list("en de à avec par pour sans le la les un une mon ma mes ton ta tes son sa ne au aux du des dans sur"),
  German: list("in im an am auf aus bei mit nach von vom zu zum zur für ohne der die das den dem ein eine einen mein meine dein deine nicht"),
  Italian: list("in di a da con su per il lo la gli le un una mio mia tuo tua non al del nel"),
  Portuguese: list("em de a com por para sem o os as um uma meu minha teu tua não ao do da no na"),
};
// Words that lean on the one before them.
const TAIL = { Polish: list("się mi ci mu go ją je"), German: list("sich") };

const PAUSE = /[,.;:!?…–—]["”»)']*$/;
const SIZE = [0, 4, 1.5, 0.3, 0, 1.5];

/** The pieces of a line, in order, punctuation kept. One piece when it is short enough. */
export function phrases(line, language) {
  const words = [];
  for (const w of (line || "").trim().split(/\s+/)) { if (tokens(w).length || !words.length) words.push(w); else words[words.length - 1] += " " + w; }
  const n = words.length;
  if (n <= LONGEST) return [words.join(" ")];
  const f = words.map((w) => fold(tokens(w).join("")));
  const has = (sets, i) => !!(sets[language] && sets[language].has(f[i]));
  // The cost of cutting before word i
  const cut = (i) => 1 + (PAUSE.test(words[i - 1]) ? -2.5 : (has(OPEN, i) ? -2 : has(LEAD, i) ? -0.5 : 0) + (has(LEAD, i - 1) || has(OPEN, i - 1) || has(TAIL, i) ? 3 : 0));
  const best = [{ cost: 0, from: 0 }];
  for (let end = 1; end <= n; end++) {
    best[end] = { cost: Infinity, from: 0 };
    for (let from = Math.max(0, end - LONGEST); from < end; from++) {
      const pauses = words.slice(from, end - 1).filter((w) => PAUSE.test(w)).length; // better cut there than run on
      const cost = best[from].cost + SIZE[end - from] + 0.5 * pauses + (from ? cut(from) : 0);
      if (cost < best[end].cost) best[end] = { cost, from };
    }
  }
  const out = [];
  for (let end = n; end > 0; end = best[end].from) out.unshift(words.slice(best[end].from, end).join(" "));
  return out;
}

/** The translation of each piece, where both lines pause equally often and every cut is at a pause; otherwise null. */
export function matching(pieces, translation) {
  const pauses = (s) => (s || "").split(/(?<=[,.;:!?…–—]["”»)']*)\s+/).filter((x) => tokens(x).length);
  if (!pieces.slice(0, -1).every((p) => PAUSE.test(p))) return null;
  const counts = pieces.map((p) => pauses(p).length), en = pauses(translation);
  if (counts.reduce((a, b) => a + b, 0) !== en.length) return null;
  return counts.map((c) => en.splice(0, c).join(" "));
}
