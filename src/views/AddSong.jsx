import React, { useEffect, useRef, useState } from "react";
import { LANGS, aiCapHit, langOf, songWordOf } from "../lib/util.js";
import { apiHeaders } from "../supabase.js";
import { blobToBase64 } from "../lib/practice.js";
import BackButton from "./BackButton.jsx";
import { isNativeApp, openOutside } from "../lib/native.js";
import { openStore } from "../lib/moved.js";
import { SHAZAM_MARKET_URL, SHAZAM_PLAY_URL, SHAZAM_WEB_URL } from "../lib/shazamShare.js";

// Set once the "Recognise by the words" notice has been accepted on this device.
const WORDS_NOTICE_KEY = "spiewnik.wordsNotice.v1";
import { useT } from "../lib/i18nContext.js";

// ---- Add a song (search, pick, or add manually) ----------------------------
// `initialQuery` prefills the box and runs it at once — used when a Spotify or
// YouTube link is shared into the app, so the usual link-resolve flow runs.
export default function AddSong({ onBack, onCreate, initialQuery = "" }) {
  const t = useT();
  const [language, setLanguage] = useState("Polish");
  const [q, setQ] = useState(initialQuery);
  const [results, setResults] = useState([]);
  const [needKey, setNeedKey] = useState("");    // "Spotify" when a pasted link needs the user's own app
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);
  const [creating, setCreating] = useState(false);
  const [manual, setManual] = useState(false);
  const [artist, setArtist] = useState("");
  const [album, setAlbum] = useState("");
  const [title, setTitle] = useState("");
  const [voiceRec, setVoiceRec] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMode, setAiMode] = useState(false);    // current results came from AI
  const [openai, setOpenai] = useState(false);     // OPENAI key present → voice + AI offered
  const vMediaRef = useRef(null), vStreamRef = useRef(null), vChunksRef = useRef([]);
  const [listen, setListen] = useState("");        // recognise by the words: "" | "rec" | "busy"
  const [listenMsg, setListenMsg] = useState("");  // string key of the message to show
  const [notice, setNotice] = useState(false);     // first-use notice for the above
  const lMediaRef = useRef(null);
  const micRef = useRef("");                       // who holds the microphone: "" | "voice" | "listen"
  const goneRef = useRef(false);

  // Leaving the screen while listening: stop the microphone, send nothing.
  useEffect(() => {
    goneRef.current = false;
    return () => {
      goneRef.current = true;
      try { if (lMediaRef.current && lMediaRef.current.state !== "inactive") lMediaRef.current.stop(); } catch {}
    };
  }, []);

  // Voice search and AI suggestions both need the OpenAI key; check once.
  useEffect(() => {
    let ok = true;
    fetch("/api/ai", { headers: apiHeaders() }).then((r) => r.json())
      .then((j) => { if (ok) setOpenai(!!(j && j.configured)); }).catch(() => {});
    return () => { ok = false; };
  }, []);

  const seqRef = useRef(0);
  async function runSearch(query) {
    const my = ++seqRef.current;
    // A pasted Spotify/YouTube link goes to the resolver; anything else is a catalogue search.
    const isLink = /^https?:\/\/\S+$/i.test(query) && /(spotify\.com|youtu\.be|youtube\.com)/i.test(query);
    const endpoint = isLink
      ? `/api/resolve?url=${encodeURIComponent(query)}`
      : `/api/search?q=${encodeURIComponent(query)}`;
    setBusy(true); setSearched(true); setAiMode(false);
    try {
      const r = await fetch(endpoint, { headers: apiHeaders() });
      const j = await r.json();
      if (my !== seqRef.current) return;              // a newer search superseded this one
      setNeedKey(j && j.error === "own_key_required" ? j.service || "Spotify" : "");
      setResults(Array.isArray(j.results) ? j.results : []);
    } catch { if (my === seqRef.current) setResults([]); }
    finally { if (my === seqRef.current) setBusy(false); }
  }
  // "Ideas by theme" — AI turns a theme / mood into a list of real songs. A
  // separate, opt-in button; the catalogue search is the default.
  async function askAI(queryArg) {
    const query = (typeof queryArg === "string" ? queryArg : q).trim();
    if (aiBusy || !query) return;
    seqRef.current++;                                  // cancel any pending live search
    setAiBusy(true); setSearched(true);
    try {
      const r = await fetch("/api/ai?op=suggest", {
        method: "POST", headers: { "Content-Type": "application/json", ...apiHeaders() },
        body: JSON.stringify({ query, language }),
      });
      if (aiCapHit(r, t)) { setResults([]); return; }
      const j = await r.json();
      setResults(Array.isArray(j.results) ? j.results : []);
      setAiMode(true);
    } catch { setResults([]); } finally { setAiBusy(false); }
  }

  // Voice search — speak a query, transcribe it with Whisper, drop it in the box
  // (the live search then runs automatically).
  async function toggleVoice() {
    if (voiceRec) {
      try { if (vMediaRef.current && vMediaRef.current.state !== "inactive") vMediaRef.current.stop(); } catch {}
      setVoiceRec(false);
      return;
    }
    if (micRef.current) return;
    micRef.current = "voice";
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { micRef.current = ""; return; }
    vStreamRef.current = stream; vChunksRef.current = [];
    const mime = window.MediaRecorder?.isTypeSupported("audio/webm") ? "audio/webm"
      : window.MediaRecorder?.isTypeSupported("audio/mp4") ? "audio/mp4" : "";
    let mr;
    try { mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); }
    catch { stream.getTracks().forEach((t) => t.stop()); micRef.current = ""; return; }
    vMediaRef.current = mr;
    const chunks = vChunksRef.current;
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = async () => {
      try { vStreamRef.current?.getTracks().forEach((t) => t.stop()); } catch {}
      setVoiceRec(false);
      micRef.current = "";
      const blob = new Blob(chunks, { type: mime || "audio/webm" });
      if (!blob.size) return;
      setBusy(true);
      try {
        const b64 = await blobToBase64(blob);
        const r = await fetch("/api/ai?op=transcribe", {
          method: "POST", headers: { "Content-Type": "application/json", ...apiHeaders() },
          body: JSON.stringify({ audio: b64, mime: mime || "audio/webm", language: langOf(language).bcp.slice(0, 2) }),
        });
        if (aiCapHit(r, t)) return;
        const j = await r.json();
        const txt = (j.text || "").trim();
        if (txt) { setQ(txt); primarySearch(txt); }    // run the search on the spoken query
      } catch {} finally { setBusy(false); }
    };
    mr.start(); setVoiceRec(true);
    setTimeout(() => { try { if (mr.state !== "inactive") mr.stop(); } catch {} }, 6000); // short query cap
  }

  // Recognise a song by its words: record up to 10 s; the server reads the sung
  // words (Whisper) and a chat model suggests the song, on the AI allowance.
  // Then put "Artist Title" in the box and run the normal search. Nothing is
  // added until the user picks a result.
  function tapWords() {
    let seen = false;
    try { seen = localStorage.getItem(WORDS_NOTICE_KEY) === "1"; } catch {}
    if (listen !== "rec" && !seen) { setNotice(true); return; }
    toggleListen();
  }
  function acceptNotice() {
    try { localStorage.setItem(WORDS_NOTICE_KEY, "1"); } catch {}
    setNotice(false);
    toggleListen();
  }
  async function toggleListen() {
    if (listen === "rec") {
      try { if (lMediaRef.current && lMediaRef.current.state !== "inactive") lMediaRef.current.stop(); } catch {}
      return;
    }
    if (micRef.current || listen) return;
    micRef.current = "listen";
    setListenMsg("");
    // AI allowance used up and no own key: say so before recording.
    try {
      const s = await fetch("/api/recognize", { headers: { ...apiHeaders() } });
      if (s.ok) {
        const st = await s.json();
        if (!st.words) { micRef.current = ""; setListenMsg("listenNeedsKey"); return; }
      }
    } catch {}
    if (goneRef.current) { micRef.current = ""; return; }
    let stream, mr;
    // The browser's voice processing is made for speech and spoils music.
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch { micRef.current = ""; setListenMsg("listenNoMic"); return; }
    const release = () => { try { stream.getTracks().forEach((tr) => tr.stop()); } catch {} micRef.current = ""; };
    if (goneRef.current) { release(); return; }
    const mime = window.MediaRecorder?.isTypeSupported("audio/webm") ? "audio/webm"
      : window.MediaRecorder?.isTypeSupported("audio/mp4") ? "audio/mp4" : "";
    try { mr = new MediaRecorder(stream, { audioBitsPerSecond: 128000, ...(mime ? { mimeType: mime } : {}) }); }
    catch { release(); setListenMsg("listenNoMic"); return; }
    lMediaRef.current = mr;
    const chunks = [];
    let timer;
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = async () => {
      clearTimeout(timer);
      release();
      if (goneRef.current) return;
      const type = mime || mr.mimeType || "audio/webm";
      const blob = new Blob(chunks, { type });
      if (!blob.size) { setListen(""); setListenMsg("listenNotFound"); return; }
      setListen("busy");
      try {
        const b64 = await blobToBase64(blob);
        const r = await fetch("/api/recognize", {
          method: "POST", headers: { "Content-Type": "application/json", ...apiHeaders() },
          body: JSON.stringify({ audio: b64, mime: type, language }),
        });
        if (aiCapHit(r, t)) return;
        const j = await r.json();
        if (goneRef.current) return;
        if (j.found) {
          const query = `${j.artist || ""} ${j.title}`.trim();
          setQ(query); primarySearch(query);
        } else if (j.error === "own_key_required") setListenMsg("listenNeedsKey");
        else if (j.error === "own_key_invalid" || j.error === "own_key_no_credit") setListenMsg("listenBadKey");
        else setListenMsg("listenNotFound");
      } catch { setListenMsg("listenNotFound"); }
      finally { setListen(""); }
    };
    mr.start(); setListen("rec");
    timer = setTimeout(() => { try { if (mr.state !== "inactive") mr.stop(); } catch {} }, 10000);
  }

  // The main search action: the catalogue (Spotify / iTunes / Deezer), or — for
  // a pasted Spotify/YouTube link — the resolver, which finds that exact track.
  function primarySearch(queryArg) {
    const query = (typeof queryArg === "string" ? queryArg : q).trim();
    if (!query) return;
    return runSearch(query);
  }
  // A shared link (or text) arrives prefilled: run it straight away.
  useEffect(() => { if (initialQuery.trim()) primarySearch(initialQuery); /* eslint-disable-next-line */ }, []);
  async function pick(res) {
    if (creating) return;
    setCreating(true);
    // AI suggestions carry no album; leave it blank (it can be filled in later
    // from the catalogue in Settings) rather than inventing one from the query.
    const album = (res.album || "").trim();
    await onCreate({ language, artist: res.artist, album, title: res.title });
  }
  async function createManual() {
    if (!title.trim() || creating) return;
    setCreating(true);
    await onCreate({ language, artist: artist.trim(), album: album.trim(), title: title.trim() });
  }
  // In the Android app, Play's page for Shazam offers Open or Install.
  function tapShazam(e) {
    if (!isNativeApp()) return;                    // a browser just follows the link
    e.preventDefault();
    openStore(SHAZAM_MARKET_URL, SHAZAM_PLAY_URL);
  }
  function tapPrivacy(e) {
    if (openOutside(window.location.origin + "/privacy")) e.preventDefault();
  }
  const webUrl = "https://www.google.com/search?q=" +
    encodeURIComponent(`${q.trim()} ${songWordOf(language)}`.trim());

  return (
    <>
      <div className="rbar">
        <BackButton onClick={onBack} />
        <div className="ttl"><h2>{t("addTitle")}</h2><p>{t("addSub")}</p></div>
      </div>
      <div className="editor">
        <div className="addlang">
          <label htmlFor="add-language">{t("songLang")}</label>
          <select id="add-language" value={language} onChange={(e) => setLanguage(e.target.value)}>
            {LANGS.map((l) => <option key={l.name} value={l.name}>{l.name}</option>)}
          </select>
        </div>

        {!manual ? (
          <>
            <label className="searchlabel" htmlFor="add-search">{t("searchHdr")}</label>
            <div className="searchrow">
              <input id="add-search" value={q} autoFocus={!initialQuery} placeholder={t("searchPh")}
                onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && primarySearch()} />
              {openai && (
                <button className={"micbtn" + (voiceRec ? " on" : "")} onClick={toggleVoice} disabled={!!listen} aria-label={t("voiceSearch")} title={t("voiceSearch")}>
                  {voiceRec ? "⏹" : "🎤"}
                </button>
              )}
              <button className="searchbtn" onClick={() => primarySearch()} disabled={busy || aiBusy || !q.trim()}>
                {busy ? "…" : t("search")}
              </button>
            </div>
            <p className="searchtip">{t("linkTip")}</p>
            <a className="aibtn shazambtn" href={SHAZAM_WEB_URL} target="_blank" rel="noreferrer" onClick={tapShazam}>
              {t("identifyShazam")}
            </a>
            <p className="searchtip">{t("shazamHint")}</p>
            <button className={"wordsbtn" + (listen === "rec" ? " on" : "")} onClick={tapWords}
              disabled={voiceRec || listen === "busy"}>
              <span aria-hidden="true">{listen === "rec" ? "⏹" : listen === "busy" ? "…" : "🎤🎵"}</span> {t("byWords")}
            </button>
            {(listen || listenMsg) && (
              <p className="searchtip" role="status">{t(listen === "rec" ? "listening" : listen === "busy" ? "listenWorking" : listenMsg)}</p>
            )}
            {notice && (
              <div className="sheetwrap" role="dialog" aria-modal="true" aria-labelledby="words-title" onClick={() => setNotice(false)}
                onKeyDown={(e) => e.key === "Escape" && setNotice(false)}>
                <div className="wordsnotice" onClick={(e) => e.stopPropagation()}>
                  <h3 id="words-title">{t("wordsNoticeH")}</h3>
                  <p>{t("wordsNoticeB")}</p>
                  <p><a href="/privacy" target="_blank" rel="noreferrer" onClick={tapPrivacy}>{t("privacyLink")}</a></p>
                  <div className="setbtns">
                    <button className="save" onClick={acceptNotice} autoFocus>{t("wordsStart")}</button>
                    <button className="cancel" onClick={() => setNotice(false)}>{t("cancel")}</button>
                  </div>
                </div>
              </div>
            )}
            {openai && (
              <>
                <button className="aibtn" onClick={() => askAI()} disabled={aiBusy || busy || !q.trim()}>
                  {aiBusy ? t("aiBusy") : t("ideasBtn")}
                </button>
                <p className="searchtip">{t("ideasTip")}</p>
              </>
            )}

            <div className="results">
              {aiMode && results.length > 0 && <p className="ailabel">{t("aiLabel")}</p>}
              {results.map((r, i) => (
                <button key={i} className="sresult" onClick={() => pick(r)} disabled={creating}>
                  <span className="meta">
                    <h3>{r.title}</h3>
                    <p>{[r.artist, r.album, r.year].filter(Boolean).join(" · ")}</p>
                  </span>
                  <span className="pickarrow">＋</span>
                </button>
              ))}
              {searched && !busy && !aiBusy && results.length === 0 && (
                <div className="noresults">{needKey ? t("spotifyLinkNeedsKey") : t("noMatches")}</div>
              )}
            </div>

            {q.trim() && (
              <div className="webfindwrap">
                <a className="webfind" href={webUrl} target="_blank" rel="noreferrer">{t("webSearch")}</a>
                <p className="webfindhint">{t("webSearchHint")}</p>
              </div>
            )}

            <button className="manuallink" onClick={() => setManual(true)}>{t("addManual")}</button>
          </>
        ) : (
          <>
            <div className="addform">
              <div><label htmlFor="add-artist">{t("artist")}</label>
                <input id="add-artist" value={artist} placeholder={t("artistPh")} onChange={(e) => setArtist(e.target.value)} /></div>
              <div><label htmlFor="add-album">{t("album")} <span className="opt">{t("optional")}</span></label>
                <input id="add-album" value={album} placeholder={t("album")} onChange={(e) => setAlbum(e.target.value)} /></div>
              <div><label htmlFor="add-title">{t("title")}</label>
                <input id="add-title" value={title} autoFocus placeholder={t("title")} onChange={(e) => setTitle(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && createManual()} /></div>
            </div>
            <div className="actions">
              <button className="save" onClick={createManual} disabled={creating}>{creating ? t("adding") : t("addPaste")}</button>
              <button className="cancel" onClick={() => setManual(false)}>{t("backSearch")}</button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
