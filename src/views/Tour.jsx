import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { STEPS, indexOf, place } from "../lib/tour.js";
import { useT } from "../lib/i18nContext.js";

const OUT = 5, GAP = 16, EDGE = 12; // the ring stands a little outside its control

/** One step of the welcome tour (lib/tour.js): a ring round the real control, and a card beside it. Nothing is locked or darkened. */
export default function Tour({ step, empty, onNext, onEnd }) {
  const t = useT();
  const s = STEPS[indexOf(step)], n = indexOf(step) + 1, last = n === STEPS.length;
  const card = useRef(null), [pos, setPos] = useState(null);

  // Follow the control: the page scrolls, players load, the phone is turned, the letters grow.
  useLayoutEffect(() => {
    let raf, was = "", found = 0;
    const look = () => {
      raf = requestAnimationFrame(look);
      const el = [...document.querySelectorAll(s.at)].find((e) => e.getClientRects().length), c = card.current;
      if (!c) return;
      // As the step starts, bring it into sight, clear of what sticks to the top. For a moment, not once: going back, the browser puts the old scroll place back a little later.
      if (el && !found) found = performance.now();
      if (el && performance.now() - found < 700) {
        const r = el.getBoundingClientRect(), bar = document.querySelector(".rhead2, .rbar"), stuck = bar && getComputedStyle(bar).position === "sticky" ? bar : null, head = stuck?.getBoundingClientRect().bottom || 0;
        if (!stuck?.contains(el) && (r.top < Math.max(head, 0) || r.bottom + c.offsetHeight + 3 * GAP > innerHeight)) window.scrollBy(0, r.top - GAP - Math.max(head, Math.min(innerHeight / 4, innerHeight - r.height - c.offsetHeight - 4 * GAP)));
      }
      const r = el && el.getBoundingClientRect(), safe = getComputedStyle(c);
      const room = { left: EDGE, right: document.documentElement.clientWidth - EDGE, top: EDGE + (parseFloat(safe.getPropertyValue("scroll-margin-top")) || 0), bottom: innerHeight - EDGE - (parseFloat(safe.getPropertyValue("scroll-margin-bottom")) || 0) };
      const seen = r && r.bottom > 0 && r.top < innerHeight;
      const ring = seen ? { left: Math.max(r.left - OUT, 2), top: r.top - OUT, right: Math.min(r.right + OUT, room.right + EDGE - 2), bottom: r.bottom + OUT, round: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 8 } : null;
      const p = { ...place(room, ring, c.offsetWidth, c.offsetHeight, GAP - OUT), ring };
      const now = JSON.stringify(p);
      if (now !== was) { was = now; setPos(p); }
    };
    look();
    return () => cancelAnimationFrame(raf);
  }, [s]);
  // Each card is read out and reached at once
  useEffect(() => { card.current?.focus({ preventScroll: true }); }, [step]);
  useEffect(() => {
    const key = (e) => { if (e.key === "Escape") onEnd(); };
    document.addEventListener("keydown", key); return () => document.removeEventListener("keydown", key);
  }, [onEnd]);

  const ring = pos && pos.ring, arrow = ring && (pos.side === "below" || pos.side === "above");
  return (
    <>
      {ring && <div className="tourring" aria-hidden="true" style={{ left: ring.left, top: ring.top, width: ring.right - ring.left, height: ring.bottom - ring.top, borderRadius: ring.round + OUT }} />}
      <div ref={card} className="tourcard" role="dialog" aria-labelledby="tour-text" tabIndex={-1}
        style={pos ? { left: pos.left, top: pos.top } : { left: EDGE, top: 0, opacity: 0 }}>
        {arrow && <i className={"tourarrow " + pos.side} aria-hidden="true" style={{ left: Math.min(Math.max((ring.left + ring.right) / 2 - pos.left, 22), (card.current?.offsetWidth || 300) - 22) }} />}
        <p id="tour-text">{t(step === "song" && !empty ? "tourOpen" : s.text, { help: t("help") })}</p>
        <div className="tournav">
          <span>{t("tourOf", { n, m: STEPS.length })}</span>
          {!last && <button type="button" onClick={onEnd}>{t("tourSkip")}</button>}
          <button type="button" className="on" onClick={onNext}>{t(last ? "tourDone" : "tourNext")}</button>
        </div>
      </div>
    </>
  );
}
