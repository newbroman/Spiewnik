import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PLAYER_KEY, SPLIT_RE, aiCapHit, esc, norm } from "../lib/util.js";
import { apiHeaders } from "../supabase.js";
import { useT } from "../lib/i18nContext.js";
import { clearLine, gradeLine, loadSongProgress } from "../lib/learning.js";
import GlossSheet from "./GlossSheet.jsx";
import BackButton from "./BackButton.jsx";
import PrintSheet from "./PrintSheet.jsx";

const MODE_KEY = "spiewnik.readmode.v1";
const LAYOUT_KEY = "spiewnik.readlayout.v1";       // cols (side by side) | stack (translation under each line)          // study | side | immersive
const PLAYER_COLLAPSED_KEY = "spiewnik.playercollapsed.v1";
const GLOSS_HINT_KEY = "spiewnik.glosshint.v1";
const WORD_SPLIT = /([\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*)/u;
const lsGet = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

// Deezer and Apple Music players (keyless, /api/players). Matches are kept on
// this device for 30 days per song, so opening a song again costs no lookup.
const PLAYERS_KEY = "spiewnik.players.v1";
const PLAYERS_TTL = 30 * 24 * 3600 * 1000;
const readPlayers = (id) => { try { const e = JSON.parse(lsGet(PLAYERS_KEY, "{}"))[id]; return e && Date.now() - e.t < PLAYERS_TTL ? e : null; } catch { return null; } };
const writePlayers = (id, v) => {
  try {
    const all = JSON.parse(lsGet(PLAYERS_KEY, "{}"));
    all[id] = { ...v, t: Date.now() };
    const ids = Object.keys(all).sort((a, b) => all[b].t - all[a].t).slice(0, 400);
    lsSet(PLAYERS_KEY, JSON.stringify(Object.fromEntries(ids.map((k) => [k, all[k]]))));
  } catch {}
};
const SOURCE_LABEL = { youtube: "YouTube", spotify: "Spotify", deezer: "Deezer", apple: "Apple Music" };

// ---- One labelled toolbar button (icon above its word) -----------------------
function ToolBtn({ icon, label, on, onClick, name = "" }) {
  return (
    <button type="button" className={"rtool" + (on ? " on" : "") + name} aria-pressed={on === undefined ? undefined : !!on} onClick={onClick}>
      <span className="rtic" aria-hidden="true">{icon}</span><span className="rtlbl">{label}</span>
    </button>
  );
}

// ---- "More": the rarer reader actions, opening on screen from the right ----
// `sections` is a list of item lists (falsy entries skipped). An item is
// { label, onClick, checked?, hint?, keepOpen? } or { heading }.
function ReaderMenu({ label, sections }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const groups = sections.filter(Boolean).map((g) => g.filter(Boolean)).filter((g) => g.some((x) => !x.heading));
  return (
    <div className="rmenuwrap" ref={ref}>
      <button type="button" className="rtool rtmore" aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen((v) => !v)}><span className="rtic" aria-hidden="true">{open ? "▴" : "▾"}</span><span className="rtlbl">{label}</span></button>
      {open && (
        <div className="rmenu" role="menu">
          {groups.map((g, gi) => (
            <div className="rmgroup" key={gi}>
              {g.map((it, i) => it.heading ? (
                <div className="rmhead" key={i}>{it.heading}</div>
              ) : (
                <button key={i} role={it.checked === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={it.checked === undefined ? undefined : !!it.checked}
                  title={it.hint} className={"rmitem" + (it.checked ? " on" : "")}
                  onClick={() => { it.onClick && it.onClick(); if (!it.keepOpen) setOpen(false); }}>
                  <span className="rmcheck" aria-hidden="true">{it.checked ? "✓" : ""}</span>{it.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---- Reader (study / side-by-side / immersive + player + auto-scroll) -------
export default function Reader({ song, targetLang, onBack, onEdit, onPractice, onFoundMedia, touring }) {
  const t = useT();
  const pl = (song.pl || "").split(SPLIT_RE);
  const en = (song.en || "").split(SPLIT_RE);
  const n = Math.max(pl.length, en.length);
  const has = song.pl && song.pl.trim();
  const [yt, setYt] = useState(song.youtubeId ?? undefined);
  const [sp, setSp] = useState(song.spotifyId ?? undefined);
  const [more, setMore] = useState(() => readPlayers(song.id));   // { deezer, apple } or null
  const [source, setSource] = useState(() => { try { return localStorage.getItem(PLAYER_KEY) || "youtube"; } catch { return "youtube"; } });

  // Start a freshly opened song at the very top — the SPA otherwise keeps the
  // previous scroll position, landing you mid-song under the sticky player.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [song.id]);

  useEffect(() => {
    let active = true;
    setYt(song.youtubeId ?? undefined);
    setSp(song.spotifyId ?? undefined);
    const resolve = async (api, cached, setter, field) => {
      if (cached !== undefined && cached !== null) return;
      try {
        const r = await fetch(`${api}?title=${encodeURIComponent(song.title)}&artist=${encodeURIComponent(song.artist || "")}`, { headers: apiHeaders() });
        if (!r.ok || !active) return;
        const j = await r.json();
        if (!active) return;
        const id = j && j.id ? j.id : "none";
        setter(id);
        onFoundMedia({ [field]: id });
      } catch { /* leave hidden */ }
    };
    resolve("/api/youtube", song.youtubeId, setYt, "youtubeId");
    resolve("/api/spotify", song.spotifyId, setSp, "spotifyId");
    const known = readPlayers(song.id);
    setMore(known);
    if (!known && !song.demo && song.title) {
      fetch(`/api/players?title=${encodeURIComponent(song.title)}&artist=${encodeURIComponent(song.artist || "")}`, { headers: apiHeaders() })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { if (!j || !active) return; const v = { deezer: j.deezer || null, apple: j.apple || null }; writePlayers(song.id, v); setMore(v); })
        .catch(() => {});
    }
    return () => { active = false; };
  }, [song.id]);

  const ytOk = yt && yt !== "none";
  const spOk = sp && sp !== "none";
  const dz = more && more.deezer;
  const am = more && more.apple;
  const avail = [ytOk && "youtube", spOk && "spotify", dz && "deezer", am && "apple"].filter(Boolean);
  const eff = avail.includes(source) ? source : avail[0];
  const pick = (s) => { setSource(s); try { localStorage.setItem(PLAYER_KEY, s); } catch {} };

  const [autoScroll, setAutoScroll] = useState(false);
  // Reading mode, remembered. "immersive" is the old Immersive toggle, unchanged.
  const [mode, setModeRaw] = useState(() => { const m = lsGet(MODE_KEY, "study"); return ["study", "side", "immersive"].includes(m) ? m : "study"; });
  useEffect(() => { if (touring) setModeRaw("study"); }, [touring]); // the welcome tour shows how a line opens
  const setMode = (m) => { setModeRaw(m); lsSet(MODE_KEY, m); };
  const [layout, setLayoutRaw] = useState(() => (lsGet(LAYOUT_KEY, "cols") === "stack" ? "stack" : "cols"));
  const toggleLayout = () => setLayoutRaw((l) => { const nx = l === "cols" ? "stack" : "cols"; lsSet(LAYOUT_KEY, nx); return nx; });
  const immersive = mode === "immersive";              // hide the English; read in the original (+ pictures)
  const study = mode === "study";
  const [collapsed, setCollapsed] = useState(() => lsGet(PLAYER_COLLAPSED_KEY, "0") === "1");
  const toggleCollapsed = () => setCollapsed((v) => { lsSet(PLAYER_COLLAPSED_KEY, v ? "0" : "1"); return !v; });
  const [revealed, setRevealed] = useState(() => new Set());
  const [progress, setProgress] = useState({});        // line idx → line_progress row (stale rows dropped)
  const [gloss, setGloss] = useState(null);            // { word, line } while the sheet is open
  const [printing, setPrinting] = useState(false);
  const [glossHint, setGlossHint] = useState(() => lsGet(GLOSS_HINT_KEY, "") !== "1");
  const dismissHint = () => { setGlossHint(false); lsSet(GLOSS_HINT_KEY, "1"); };

  useEffect(() => {
    let ok = true;
    setRevealed(new Set()); setProgress({}); setGloss(null);
    if (!song.demo) loadSongProgress(song).then((p) => { if (ok) setProgress(p); }).catch(() => {});
    return () => { ok = false; };
  }, [song.id, song.pl]);

  const lineIdxs = Array.from({ length: n }, (_, i) => i).filter((i) => (pl[i] || "").trim());
  const allRevealed = lineIdxs.length > 0 && lineIdxs.every((i) => revealed.has(i));
  const toggleLine = (i) => setRevealed((prev) => { const s = new Set(prev); s.has(i) ? s.delete(i) : s.add(i); return s; });
  const toggleAll = () => setRevealed(allRevealed ? new Set() : new Set(lineIdxs));

  const mark = async (i, state) => {
    const prev = progress[i];
    if (prev && prev.state === state) {                // tap the active state again to clear it
      setProgress((p) => { const q = { ...p }; delete q[i]; return q; });
      if (!(await clearLine(song, i))) setProgress((p) => ({ ...p, [i]: prev }));
      return;
    }
    setProgress((p) => ({ ...p, [i]: { ...(prev || {}), state } }));   // optimistic
    const row = await gradeLine(song, i, state, prev);
    setProgress((p) => { const q = { ...p }; if (row) q[i] = row; else if (prev) q[i] = prev; else delete q[i]; return q; });
  };

  // Press-and-hold a word (Study mode) → gloss sheet. A hold suppresses the tap.
  const lp = useRef({ timer: 0, fired: false, x: 0, y: 0 });
  const holdStart = (e, line) => {
    const el = e.target.closest && e.target.closest("[data-w]");
    lp.current.fired = false;
    clearTimeout(lp.current.timer);
    if (!el || song.demo) return;
    lp.current.x = e.clientX; lp.current.y = e.clientY;
    lp.current.timer = setTimeout(() => {
      lp.current.fired = true;
      try { navigator.vibrate && navigator.vibrate(12); } catch {}
      dismissHint();
      setGloss({ word: el.getAttribute("data-w"), line });
    }, 480);
  };
  const holdMove = (e) => {
    if (Math.abs(e.clientX - lp.current.x) > 10 || Math.abs(e.clientY - lp.current.y) > 10) clearTimeout(lp.current.timer);
  };
  const holdEnd = () => clearTimeout(lp.current.timer);
  const onLineClick = (i) => {
    if (lp.current.fired) { lp.current.fired = false; return; }
    toggleLine(i);
  };
  const onLineKey = (e, i) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleLine(i); }
  };
  const [emoji, setEmoji] = useState(null);            // emoji per line, or null when off
  const [emojiBusy, setEmojiBusy] = useState(false);
  const [illustOk, setIllustOk] = useState(false);     // OpenAI key present → emoji anchors offered

  useEffect(() => {
    let ok = true;
    fetch("/api/ai", { headers: apiHeaders() }).then((r) => r.json())
      .then((j) => { if (ok) setIllustOk(!!(j && j.configured)); }).catch(() => {});
    return () => { ok = false; };
  }, []);

  const illustrate = async () => {
    if (emojiBusy) return;
    if (emoji) { setEmoji(null); return; }              // toggle the anchors off
    setEmojiBusy(true);
    try {
      const r = await fetch("/api/ai?op=illustrate", {
        method: "POST", headers: { "Content-Type": "application/json", ...apiHeaders() },
        body: JSON.stringify({ lines: pl.map((l) => l.trim()), language: song.language }),
      });
      if (aiCapHit(r, t)) return;
      const j = await r.json();
      if (Array.isArray(j.emoji)) setEmoji(j.emoji);
    } catch {} finally { setEmojiBusy(false); }
  };
  const [scrollSpeed, setScrollSpeed] = useState(8);
  // The auto-scroll control fades after a few seconds; any tap brings it back.
  const [pillShown, setPillShown] = useState(true);
  const pillTimer = useRef(0);
  const wakePill = () => { setPillShown(true); clearTimeout(pillTimer.current); pillTimer.current = setTimeout(() => setPillShown(false), 3500); };
  useEffect(() => {
    if (!autoScroll) { clearTimeout(pillTimer.current); return; }
    wakePill();
    window.addEventListener("pointerdown", wakePill);
    return () => { window.removeEventListener("pointerdown", wakePill); clearTimeout(pillTimer.current); };
    // eslint-disable-next-line
  }, [autoScroll]);
  // Once the teleprompter has been used, keep run-out space below the song so
  // the LAST line can roll up to the reading spot under the sticky player
  // (without it, scrolling hit the page bottom while several lines were still
  // below the reading spot, and autoscroll switched itself off too early).
  const [runout, setRunout] = useState(false);
  const headRef = useRef(null);
  const [headH, setHeadH] = useState(0);
  useEffect(() => {
    const el = headRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setHeadH(el.getBoundingClientRect().height));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { if (autoScroll) setRunout(true); }, [autoScroll]);
  useEffect(() => { setRunout(false); }, [song.id]);
  useEffect(() => {
    if (!autoScroll) return;
    let raf, last = performance.now(), acc = 0, stuck = 0;
    const step = (now) => {
      acc += ((now - last) / 1000) * scrollSpeed; last = now;
      if (acc >= 1) {
        const px = Math.floor(acc); acc -= px;
        const before = window.scrollY;
        window.scrollTo(0, before + px);
        // End = the page genuinely can't move any further (robust on phones,
        // where innerHeight-based maths can be off), not a computed maximum.
        if (window.scrollY <= before) { if (++stuck > 30) { setAutoScroll(false); return; } }
        else stuck = 0;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [autoScroll, scrollSpeed]);

  return (
    <>
      <div className="rhead2" ref={headRef}>
        <div className="rbar">
          <BackButton onClick={onBack} />
          <div className="ttl">
            <h2>{song.title}</h2>
            {song.titleEn && norm(song.titleEn) !== norm(song.title) && <p className="ttltrans">{song.titleEn}</p>}
            <p>{[song.artist,
                 song.album ? song.album + (song.albumEn && norm(song.albumEn) !== norm(song.album) ? ` (${song.albumEn})` : "") : "",
                 song.language].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        {/* The main actions as labelled buttons (Martin, 14 Dec 2026: "visible buttons with labels"); "More" on the
            right holds the rarer ones and opens on screen. */}
        <div className="rtools" role="toolbar" aria-label={t("readerTools")}>
          {avail.length > 0 && <ToolBtn icon="♪" label={t("listen")} on={!collapsed} onClick={toggleCollapsed} />}
          {has && <ToolBtn icon="⇄" label={t("translation")} on={mode === "side"} onClick={() => setMode(mode === "side" ? "study" : "side")} />}
          {has && <ToolBtn icon="🎤" label={t("practice")} name=" topractice" onClick={onPractice} />}
          <ToolBtn icon="✎" label={t("edit")} onClick={onEdit} />
          <ReaderMenu label={t("more")} sections={[
            has && [
              { heading: t("readMode") },
              { label: t("modeStudy"), checked: study, onClick: () => setMode("study") },
              { label: t("modeSide"), checked: mode === "side", onClick: () => setMode("side") },
              { label: t("immersive"), checked: immersive, onClick: () => setMode(immersive ? "side" : "immersive") },
              !(immersive && !emoji) && { label: layout === "cols" ? "☰ " + t("layoutStack") : "▥ " + t("layoutCols"), hint: t(layout === "cols" ? "layoutToStack" : "layoutToCols"), onClick: toggleLayout },
              study && { label: allRevealed ? t("hideAll") : t("revealAll"), onClick: toggleAll },
            ],
            [
              (avail.length > 1 || has) && { heading: t("menuPlayer") },
              ...(avail.length > 1 ? avail.map((s) => ({ label: SOURCE_LABEL[s], checked: eff === s, onClick: () => pick(s) })) : []),
              has && { label: t("autoScroll"), checked: autoScroll, onClick: () => setAutoScroll((v) => !v) },
            ],
            has && [
              { label: "⎙ " + t("printSheet"), onClick: () => setPrinting(true) },
              illustOk && !song.demo && { label: emojiBusy ? "…" : t("illustrate"), checked: !!emoji, onClick: illustrate, keepOpen: emojiBusy },
            ],
          ]} />
        </div>
        {avail.length > 0 && (
          <div className={"playerbox" + (collapsed ? " collapsed" : "")}>
            <div className="plframe" aria-hidden={collapsed || undefined}>
            {eff === "youtube" ? (
              <iframe key={yt} className="yt" title="YouTube player"
                src={`https://www.youtube.com/embed/${yt}?rel=0`} loading="lazy" allowFullScreen
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" />
            ) : eff === "deezer" ? (
              <iframe key={dz} className="spotify" title="Deezer player"
                src={`https://widget.deezer.com/widget/dark/track/${dz}`} width="100%" height="152" loading="lazy"
                allow="encrypted-media; clipboard-write" />
            ) : eff === "apple" ? (
              <iframe key={am.id} className="spotify" title="Apple Music player"
                src={`https://embed.music.apple.com/${am.country}/album/${am.album}?i=${am.id}`} width="100%" height="175" loading="lazy"
                allow="autoplay *; encrypted-media *; fullscreen *; clipboard-write"
                sandbox="allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation" />
            ) : (
              <iframe className="spotify" title="Spotify player"
                src={`https://open.spotify.com/embed/track/${sp}`} width="100%" height="152" loading="lazy"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" />
            )}
            </div>
          </div>
        )}
      </div>
      {autoScroll && (
        <div className={"aspill" + (pillShown ? "" : " faded")} role="toolbar" aria-label={t("autoScroll")}
          onPointerDown={wakePill}>
          <button aria-label={t("ariaSlower")} onClick={() => { wakePill(); setScrollSpeed((x) => Math.max(2, x - 3)); }}>−</button>
          <span>{t("autoScroll")}</span>
          <button aria-label={t("ariaFaster")} onClick={() => { wakePill(); setScrollSpeed((x) => Math.min(44, x + 3)); }}>+</button>
          <button className="asstop" aria-label={t("stopScroll")} onClick={() => setAutoScroll(false)}>■</button>
        </div>
      )}
      <div className="sheet">
        {!has ? (
          <div className="emptysheet">{t("noLyricsHere")}<br />{t("tapEditToPaste")}</div>
        ) : study ? (
          <>
            {glossHint && !touring && !song.demo && (
              <div className="glosshint" role="note">
                <span>{t("glossHint")}</span>
                <button onClick={dismissHint}>{t("gotIt")}</button>
              </div>
            )}
            <div className={"study " + (layout === "cols" ? "scols" : "sstack")}>
              {Array.from({ length: n }).map((_, i) => {
                const p = (pl[i] || "").trim(), e = (en[i] || "").trim();
                const em = emoji && emoji[i] ? emoji[i] : "";
                if (!p) return e ? <div key={i} className="sline orphan"><span className="sen">{e}</span></div> : <div key={i} className="sgap" />;
                const open = revealed.has(i);
                const st = progress[i] && progress[i].state;
                return (
                  <div key={i} className={"sline" + (open ? " open" : "") + (st ? " st-" + st : "")}>
                    <div className="slinebtn" role="button" tabIndex={0} aria-expanded={open}
                      onClick={() => onLineClick(i)} onKeyDown={(ev) => onLineKey(ev, i)}
                      onPointerDown={(ev) => holdStart(ev, p)} onPointerMove={holdMove}
                      onPointerUp={holdEnd} onPointerCancel={holdEnd} onPointerLeave={holdEnd}
                      onContextMenu={(ev) => { if (ev.target.closest && ev.target.closest("[data-w]")) ev.preventDefault(); }}>
                      <span className="spl">
                        {p.split(WORD_SPLIT).map((part, k) => (k % 2 ? <span key={k} className="sw" data-w={part}>{part}</span> : part))}
                        {st && <span className={"sbadge " + st} title={t(st === "known" ? "lineKnown" : "lineShaky")}><span className="vh">{t(st === "known" ? "lineKnown" : "lineShaky")}</span></span>}
                      </span>
                      {open ? <span className="sen">{em ? <span className="cememoji">{em} </span> : null}{e || "—"}</span>
                        : layout === "cols" ? <span className="sen sph" aria-hidden="true">···</span> : null}
                    </div>
                    {open && !song.demo && (
                      <div className="lstate" role="group" aria-label={t("lineStateAria")}>
                        <button className={"lsbtn known" + (st === "known" ? " on" : "")} aria-pressed={st === "known"} onClick={() => mark(i, "known")}>✓ {t("lineKnown")}</button>
                        <button className={"lsbtn shaky" + (st === "shaky" ? " on" : "")} aria-pressed={st === "shaky"} onClick={() => mark(i, "shaky")}>~ {t("lineShaky")}</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="immhint">{t("studyHint")}</p>
          </>
        ) : (
          <>
            <div className={"sheethead" + (immersive && !emoji ? " solo" : "") + (layout === "stack" ? " gstack" : "")}>
              <span>{song.language}</span>
              {!(immersive && !emoji) && <span>{immersive ? t("picturesCol") : (targetLang || "English")}</span>}
            </div>
            <div className={"grid" + (immersive && !emoji ? " solo" : "") + (layout === "stack" ? " gstack" : "")}>
              {Array.from({ length: n }).map((_, i) => {
                const p = (pl[i] || "").trim(), e = (en[i] || "").trim();
                const em = emoji && emoji[i] ? emoji[i] : "";
                if (!p && !e) return <React.Fragment key={i}><div className="cell gap pl" /><div className="cell gap en" /></React.Fragment>;
                return (
                  <React.Fragment key={i}>
                    <div className="cell pl">{esc(p) || " "}</div>
                    <div className="cell en">{em ? <span className="cememoji">{em} </span> : null}{!immersive && e ? esc(e) : null}{!em && (immersive || !e) ? " " : null}</div>
                  </React.Fragment>
                );
              })}
            </div>
            {immersive && <p className="immhint">{t("immHint")}</p>}
          </>
        )}
      </div>
      {runout && has && (
        <div aria-hidden="true" style={{ height: `max(0px, calc(100vh - ${Math.round(headH) + 96}px))` }} />
      )}
      {gloss && <GlossSheet song={song} word={gloss.word} line={gloss.line} targetLang={targetLang} onClose={() => setGloss(null)} />}
      {printing && <PrintSheet song={song} targetLang={targetLang} onClose={() => setPrinting(false)} />}
    </>
  );
}
