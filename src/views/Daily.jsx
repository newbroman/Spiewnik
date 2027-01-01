import React, { useEffect, useMemo, useRef, useState } from "react";
import BackButton from "./BackButton.jsx";
import { afterTurn, around, buildPool, gradeFor, loadToday, pickRound, saveToday } from "../lib/daily.js";
import { gradeRow, loadProgressRows, loadVocab, useLearningChanges } from "../lib/learning.js";
import { listenOnce } from "../lib/listen.js";
import { judge } from "../lib/marking.js";
import { nextTap, say, SLOW_RATES, stopSaying } from "../lib/speech.js";
import { langOf } from "../lib/util.js";
import { useT } from "../lib/i18nContext.js";

const loadRound = async (songs, recent) => {
  const [vocab, rows] = await Promise.all([loadVocab(), loadProgressRows()]);
  return pickRound(buildPool({ songs, vocab, recent }), rows, loadToday().seen);
};

// ---- The card on the first page ----------------------------------------------
export function DailyCard({ songs, recent, onStart }) {
  const t = useT();
  const [turns, setTurns] = useState(null);
  const [tick, setTick] = useState(0);
  useLearningChanges(() => setTick((x) => x + 1));
  const key = songs.map((s) => s.id + ":" + (s.pl || "").length + ":" + (s.en || "").length).join(",");
  useEffect(() => {
    let ok = true;
    loadRound(songs, recent).then((r) => { if (ok) setTurns(r); }).catch(() => { if (ok) setTurns([]); });
    return () => { ok = false; };
  }, [key, tick]);
  const done = loadToday().done, fresh = turns ? turns.filter((x) => x.fresh).length : 0;
  return (
    <section className="dailycard" aria-labelledby="daily-h">
      <h2 id="daily-h">{t("daily")}</h2>
      <p>{!turns ? "…" : !turns.length ? t(done ? "dailyAllDone" : "dailyNone")
        : (done ? t("dailyDoneToday") + " " : "") + t(turns.length > fresh ? "dailyCount" : "dailyCountNew", { n: turns.length - fresh, m: fresh })}</p>
      {(!turns || turns.length > 0) && <button className="pracbtn on" onClick={onStart} disabled={!turns}>{t(done ? "dailyAnother" : "dailyStart")}</button>}
    </section>
  );
}

// ---- One word or line ----------------------------------------------------------
function Turn({ turn, aloud, onDone }) {
  const t = useT();
  const { item, fresh } = turn;
  const { bcp, name: lang } = langOf(item.language);
  const [said, setSaid] = useState(null);        // the last judged answer
  const [again, setAgain] = useState(false);     // a new try has begun: the last mark is put away until this one is marked
  const [first, setFirst] = useState(null);      // the first answer: that one counts
  const [helped, setHelped] = useState(false);
  const [looked, setLooked] = useState(false);   // "Show answer": the learner marks it
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const [ear, setEar] = useState(null);          // null | "starting" | "live" | "checking"
  const [note, setNote] = useState(null);        // why nothing was heard or spoken: an i18n key
  const tap = useRef(null), hearing = useRef(null), sayNo = useRef(0), goOn = useRef(null);
  const open = fresh || looked || !!said;
  const parts = useMemo(() => item.ctx || (item.kind === "word" ? around(item.line, item.pl) : null), [item]);

  const speak = (rate = SLOW_RATES[0]) => {
    const n = ++sayNo.current;
    say(item.pl, bcp, rate).then(() => { if (n === sayNo.current) setNote(null); }, (e) => { if (n === sayNo.current) setNote(e.message); });
  };
  useEffect(() => {
    if (fresh && aloud) speak();
    return () => { sayNo.current++; stopSaying(); hearing.current?.cancel(); };
  }, []);
  useEffect(() => { if (said?.right || looked) goOn.current?.focus({ preventScroll: true }); }, [said, looked]);

  // The phone must not hear itself: listening stops before anything is played
  const stopEar = () => { hearing.current?.cancel(); hearing.current = null; setEar(null); };
  const onListen = () => {
    stopEar();
    if (!open) setHelped(true);
    tap.current = nextTap(tap.current, Date.now(), SLOW_RATES);
    speak(tap.current.rate);
  };
  const answered = (r) => {
    setSaid(r); setAgain(false);
    if (fresh) return;
    if (first === null) setFirst(r);
    if (!r.right) speak();
  };
  const onSay = () => {
    if (ear) { hearing.current?.finish(); return; }
    sayNo.current++; stopSaying(); setNote(null); setAgain(true); setEar("starting");
    const h = hearing.current = listenOnce({ bcp, expect: item.accept.filter(Boolean), tr: t, onState: setEar });
    h.heard.then((texts) => { if (h !== hearing.current) return; const r = texts && judge(item, texts); setEar(null); if (r) answered(r); else if (texts) setNote("earSilence"); },
      (e) => { if (h !== hearing.current) return; setEar(null); if (e.message === "cap") setTyping(true); else { setNote(e.message); if (e.message === "earNone") setTyping(true); } });
  };
  const onType = (e) => { e.preventDefault(); const r = judge(item, [text], false); if (r) { setTyping(false); setText(""); answered({ ...r, typed: true }); } };
  const reveal = () => { stopEar(); setTyping(false); setLooked(true); speak(); };

  const right = !!said?.right;
  const passed = right || !!said?.near || !!first?.right || !!first?.near; // partly right is enough to go on, but it comes sooner
  const sayButton = (
    <button className={"pracbtn" + (right ? "" : " on")} onClick={onSay} disabled={ear === "checking"}>
      {ear === "live" ? t("dailyListening") : ear === "starting" ? t("getReady") : said ? t("dailySayAgain") : t("dailySay")}
    </button>
  );
  return (
    <div className="prac daily">
      {open && item.title && <p className="revsrc">{item.title}</p>}
      {!open && <p className="dailyask">{t(item.ctx ? "dailyAskPart" : "dailyAsk", { lang })}</p>}
      <div className={"pracline" + (item.kind === "word" ? " big" : "")} lang={open ? bcp : undefined}>
        {!open ? item.cue : said && !again ? said.marks.map((m, i) => (
          <span key={i} className={m.type === "missing" ? "wmiss" : m.type === "near" ? "wdia" : "wok"}>{m.w}{" "}</span>
        )) : item.pl}
      </div>
      {open && <div className="pracen">{item.cue}</div>}
      {parts && (
        <div className="dailyctx" lang={bcp}>{parts[0]}{open ? <b>{parts[1]}</b> : <span className="dailyhole" role="img" aria-label={t(item.ctx ? "dailyGapPart" : "dailyGap")} />}{parts[2]}</div>
      )}
      <div className="dailyfb" role="status">
        {ear === "live" && <p className="cfb dia">{t("speakNow")}</p>}
        {ear === "checking" && <p className="cfb dia">{t("checking")}</p>}
        {!ear && said && !again && (<>
          <p className={"cfb " + (right ? "ok" : "dia")}>{t(right ? (said.n === said.total ? "clozeRight" : "dailyGood") : said.near ? "dailyNear" : "dailyNotQuite")}</p>
          {(!said.typed || !said.exact) && <p className="pracheard">{t("dailyHeard", { heard: said.given })}</p>}
        </>)}
        {!ear && note && <p className="pracnote">{t(note)}</p>}
      </div>

      {typing && !looked && (
        <form className="clozeform" onSubmit={onType}>
          <input className="clozeinput" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("dailyTypePh")} aria-label={t("dailyTypePh")}
            autoFocus autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} lang={bcp} />
          <button className="pracbtn on" type="submit">{t("clozeCheck")}</button>
        </form>
      )}
      {looked ? <p className="dailyask">{t("dailyKnew")}</p> : (
        <div className="pracbtns">
          {open && <button className="pracbtn" onClick={onListen} disabled={ear === "checking"}>{t("listen")}</button>}
          {sayButton}
          {!open && !typing && <button className="pracbtn" onClick={() => { stopEar(); setTyping(true); }}>{t("dailyType")}</button>}
        </div>
      )}
      {fresh && !said && <p className="prachint">{t("dailySlowHint")}</p>}

      <div className="dailyfoot">
        {looked ? (<>
          <button className="pracbtn" onClick={() => onDone(false)}>{t("dailyMissed")}</button>
          <button className="pracbtn on" ref={goOn} onClick={() => onDone(true, helped)}>{t("dailyGot")}</button>
        </>) : fresh ? (
          <button className={"pracbtn" + (right ? " on" : "")} ref={goOn} onClick={() => onDone(true)}>{t("dailyGo")}</button>
        ) : !said ? (<>
          <button className="pracbtn" onClick={onListen} disabled={ear === "checking"}>{t("dailyHear")}</button>
          <button className="pracbtn" onClick={reveal}>{t("clozeReveal")}</button>
        </>) : (<>
          {!right && <button className="pracbtn" onClick={() => onDone(true, helped)}>{t("dailyWasRight")}</button>}
          <button className={"pracbtn" + (right ? " on" : "")} ref={goOn} onClick={() => onDone(passed, helped || !first?.right)}>{t("dailyGo")}</button>
        </>)}
      </div>
    </div>
  );
}

// ---- The round -------------------------------------------------------------------
export default function Daily({ songs, recent, onBack }) {
  const t = useT();
  const [turns, setTurns] = useState(null);      // null = loading
  const [tally, setTally] = useState({ asked: 0, right: 0, steps: 0 });
  const [unsaved, setUnsaved] = useState(false);
  const tapped = useRef(false);                  // the voice never starts by itself: a round's first phrase waits for Listen (Martin, 1 Jan 2027)
  const rows = useRef(new Map());                // the newest progress row of each item in this round

  const start = () => {
    tapped.current = false; setTurns(null); setTally({ asked: 0, right: 0, steps: 0 }); setUnsaved(false); rows.current = new Map();
    loadRound(songs, recent).then(setTurns).catch(() => setTurns([]));
  };
  useEffect(start, []);

  const turn = turns && turns[0];
  const done = (known, helped = false) => {
    const { item, fresh, back } = turn;
    tapped.current = true;
    saveToday({ key: item.key });
    if (!fresh) {
      const g = gradeFor(known, helped, back), prev = rows.current.get(item.key) || turn.row;
      const saving = gradeRow(item.songId, item.idx, item.pl, g, prev);
      saving.then((row) => { if (row) rows.current.set(item.key, row); else setUnsaved(true); }, () => setUnsaved(true));
      if (!back) setTally((x) => ({ ...x, asked: x.asked + 1, right: x.right + (g === "known" ? 1 : 0) }));
    }
    const next = afterTurn(turns, known);
    if (!next.length) saveToday({ done: true });
    setTally((x) => ({ ...x, steps: x.steps + 1 }));
    setTurns(next);
  };

  // A new one is met and then asked, so it stands for two steps
  const left = turns ? turns.reduce((n, x) => n + (x.fresh ? 2 : 1), 0) : 0;
  const kind = !turn ? "" : turn.fresh ? t(turn.item.kind === "word" ? "dailyNewWord" : "dailyNewLine") : t("dailyMemory");
  return (
    <>
      <div className="rbar">
        <BackButton onClick={onBack} />
        <div className="ttl">
          <h2>{t("daily")}</h2>
          <p>{!turns ? "…" : turn ? t("dailyLeft", { kind, n: left }) : ""}</p>
        </div>
      </div>
      {turn && <div className="dailybar" aria-hidden="true"><i style={{ width: `${(100 * tally.steps) / (tally.steps + left)}%` }} /></div>}
      {turn && <Turn key={turn.item.key + turn.fresh + !!turn.back} turn={turn} aloud={tapped.current} onDone={done} />}
      {turns && !turn && (
        <div className="prac daily">
          {tally.asked > 0 ? (<>
            <div className="pracline" role="status">{t("dailyEnd")}</div>
            <div className="pracen">{t("dailyScore", { n: tally.right, m: tally.asked })}</div>
            {unsaved && <p className="pracnote">{t("dailyUnsaved")}</p>}
            <div className="dailyfoot">
              <button className="pracbtn" onClick={start}>{t("dailyAnother")}</button>
              <button className="pracbtn on" onClick={onBack}>{t("dailyFinish")}</button>
            </div>
          </>) : <p className="pracnote">{t(loadToday().seen.size ? "dailyAllDone" : "dailyNone")}</p>}
        </div>
      )}
    </>
  );
}
