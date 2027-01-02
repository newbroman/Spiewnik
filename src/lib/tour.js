// ============================================================================
//  The welcome tour: a small card on the real screen and a ring round one real
//  control at a time (the pattern for all of Martin's apps: kit/TOUR.md in
//  hollingham-apps-hq, agreed 2 Jan 2027). Pure functions; the card itself is
//  views/Tour.jsx.
// ============================================================================

// `view`: the screen a step belongs to. On any other screen the tour waits.
export const STEPS = [
  { id: "song", view: "list", at: ".samplebtn, .contcard, .artbtn", text: "tourSong" },
  { id: "line", view: "reader", at: ".slinebtn", text: "tourLine" },
  { id: "practice", view: "reader", at: ".rtool.topractice", text: "tourPractice" },
  { id: "daily", view: "list", at: ".dailycard", text: "tourDaily" },
  { id: "add", view: "list", at: ".emptyhero .add, .addtop .add", text: "tourAddOwn" },
  // the setup (Martin, 2 Jan 2027: the tour "should go through the setup"), so here it is longer than the pattern's six steps
  { id: "setup", view: "list", at: ".topact", text: "tourSetup" },
  { id: "lang", view: "settings", at: ".setlang", text: "tourLang" },
  { id: "deepl", view: "settings", at: ".key-deepl .keyfields", text: "tourDeepl" },
  { id: "openai", view: "settings", at: ".key-openai .keyfields", text: "tourOpenai" },
  { id: "youtube", view: "settings", at: ".key-youtube .keyfields", text: "tourYoutube" },
  { id: "spotify", view: "settings", at: ".key-spotify .keyfields", text: "tourSpotify" },
  { id: "help", view: "settings", at: ".rbar .topact", text: "tourHelp" },
];
export const indexOf = (id) => STEPS.findIndex((s) => s.id === id);

/** What Next leads to, or null when the tour is over. `song`: one that can be read is in the library. */
export function after(id, song) {
  if (id === "song" && !song) return "add"; // nothing to read or practise with yet
  return STEPS[indexOf(id) + 1]?.id || null;
}

/** The step to show after the person has gone to another screen by themselves (null: the tour is over). */
export function moved(id, view, readable) {
  if (id === "song" && view === "reader" && readable) return "line";
  if ((id === "line" || id === "practice") && view === "list") return "daily";
  if (id === "setup" && view === "settings") return "lang";
  if (STEPS[indexOf(id)].view === "settings" && view !== "settings") return null;
  return id;
}

/** By itself only for somebody new, once, and not when a link or another app opened this one. */
export const opensItself = ({ seen, called, view, songs }) => !seen && !called && view === "list" && songs === 0;

/** Where a card of w × h goes inside `room`, pointing at `target`: under it, above, right, left, or where it covers least. */
export function place(room, target, w, h, gap) {
  const x = (v) => Math.min(Math.max(v, room.left), Math.max(room.left, room.right - w));
  const y = (v) => Math.min(Math.max(v, room.top), Math.max(room.top, room.bottom - h));
  if (!target) return { left: x((room.left + room.right - w) / 2), top: y(room.bottom - h), side: "over" };
  const midX = x((target.left + target.right - w) / 2), midY = y((target.top + target.bottom - h) / 2);
  if (target.bottom + gap + h <= room.bottom) return { left: midX, top: y(target.bottom + gap), side: "below" };
  if (target.top - gap - h >= room.top) return { left: midX, top: y(target.top - gap - h), side: "above" };
  if (target.right + gap + w <= room.right) return { left: x(target.right + gap), top: midY, side: "right" };
  if (target.left - gap - w >= room.left) return { left: x(target.left - gap - w), top: midY, side: "left" };
  const covers = ([l, t]) => Math.max(0, Math.min(l + w, target.right) - Math.max(l, target.left)) * Math.max(0, Math.min(t + h, target.bottom) - Math.max(t, target.top));
  const [l, t] = [[midX, room.bottom - h], [midX, room.top]].map(([a, b]) => [x(a), y(b)]).reduce((a, b) => (covers(b) < covers(a) ? b : a));
  return { left: l, top: t, side: "over" };
}
