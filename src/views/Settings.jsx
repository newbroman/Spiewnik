import React, { useEffect, useState } from "react";
import { loadSupporter, buySupporter, formatPrice, isKnownSupporter } from "../lib/billing.js";
import { isTWA, wrapperVersionCode } from "../lib/local.js";

/* global __WEB_VERSION__ */
const WEB_VERSION = typeof __WEB_VERSION__ === "string" ? __WEB_VERSION__ : "dev";
import { LANGS } from "../lib/util.js";
import { CHARS_PER_SONG, trialLeft } from "../lib/translate.js";
import BackButton from "./BackButton.jsx";
import { useT } from "../lib/i18nContext.js";

const DEEPL_SIGNUP = "https://www.deepl.com/pro-api";
const OPENAI_SIGNUP = "https://platform.openai.com/api-keys";
// YouTube: create a project WITHOUT a billing account first (then the API can
// never charge), then enable the API in that project.
const YOUTUBE_PROJECT = "https://console.cloud.google.com/projectcreate";
const YOUTUBE_SIGNUP = "https://console.cloud.google.com/apis/library/youtube.googleapis.com";
const SPOTIFY_SIGNUP = "https://developer.spotify.com/dashboard";
const AUDD_SIGNUP = "https://dashboard.audd.io";

// One card for a user's own service key(s): OpenAI, YouTube and AudD take one field,
// Spotify two (client ID and secret). `onSave(values)` gets an array in field
// order and resolves to true when saved; all-empty removes the key.
function OwnKeyCard({ title, has, status, what, steps, warn, links, signup, signupLabel, fields, hint, onSave }) {
  const t = useT();
  const [vals, setVals] = useState(() => fields.map(() => ""));
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const filled = vals.every((v) => v.trim());
  const save = async () => { if (!filled || busy) return; setBusy(true); const ok = await onSave(vals.map((v) => v.trim())); setBusy(false); if (ok) setVals(fields.map(() => "")); };
  const remove = async () => { setBusy(true); await onSave(fields.map(() => "")); setBusy(false); };
  return (
    <div className="setcard" style={{ marginTop: 16 }}>
      <h3>{title}</h3>
      {status}
      <div className="keyexplain">
        <h4>{t("openaiWhatH")}</h4>
        <p>{what}</p>
        {steps && <p>{steps}</p>}
        {warn && <p className="keywarn">{warn}</p>}
        {(links || [[signup, signupLabel]]).map(([href, label]) => (
          <a key={href} className="findbtn" href={href} target="_blank" rel="noreferrer">{label}</a>
        ))}
      </div>
      {fields.map((f, i) => (
        <div className="pwfield" key={i} style={i ? { marginTop: 8 } : undefined}>
          <input type={show ? "text" : "password"} value={vals[i]} placeholder={has ? t("enterNewKey") : f}
            aria-label={f} autoCapitalize="off" autoCorrect="off" spellCheck={false}
            onChange={(e) => { const v = e.target.value; setVals((a) => a.map((x, j) => (j === i ? v : x))); }}
            onKeyDown={(e) => e.key === "Enter" && save()} />
          {i === 0 && <button type="button" className="pweye" onClick={() => setShow((v) => !v)} aria-label={show ? t("hide") : t("show")}>{show ? t("hide") : t("show")}</button>}
        </div>
      ))}
      <div className="setbtns">
        <button className="save" onClick={save} disabled={busy || !filled}>{busy ? t("keyChecking") : t("saveKey")}</button>
        {has && <button className="cancel" onClick={remove} disabled={busy}>{t("remove")}</button>}
      </div>
      <p className="hint2">{hint}</p>
    </div>
  );
}

// The one-off supporter purchase (stage D). Shows only inside the Play app with
// Play Billing; name, price and description come from Play at run time.
function SupporterCard({ st, setSt }) {
  const t = useT();
  const [phase, setPhase] = useState("");      // "" | "busy" | "pending" | "error"
  if (!st || !st.available) return null;
  const price = st.item ? formatPrice(st.item.price) : "";
  // Play appends the app's name to product titles: "Supporter (Śpiewnik – Learn by Song)".
  const title = (st.item && st.item.title ? st.item.title.replace(/\s*\([^)]*\)\s*$/, "") : "") || t("supportH");
  const buy = async () => {
    setPhase("busy");
    const r = await buySupporter();
    if (r === "done") { setSt((x) => ({ ...x, owned: true })); setPhase(""); }
    else setPhase(r === "cancelled" ? "" : r);
  };
  return (
    <div className="setcard" style={{ marginTop: 16 }}>
      <h3>{title}</h3>
      {st.owned ? (
        <p className="setstate ok">{t("supportThanks")}</p>
      ) : phase === "pending" ? (
        <p className="setstate ok">{t("supportPending")}</p>
      ) : (
        <>
          {st.item && st.item.description && <p className="setstate">{st.item.description}</p>}
          <p className="setstate">{t("supportTerms", { price })}</p>
          <div className="setbtns">
            <button className="save" onClick={buy} disabled={phase === "busy" || !st.item}>
              {phase === "busy" ? t("supportBusy") : t("supportBtn", { price })}
            </button>
          </div>
          {phase === "error" && <p className="hint2">{t("supportError")}</p>}
        </>
      )}
    </div>
  );
}

// ---- Settings (translation language, allowance, your own DeepL and OpenAI keys)
// `usage` is { hasKey, trial:{used,limit}, ai:{used,limit} } from the server
// (null if not known yet). `onSave(key)` goes through /api/translate op:"setkey".
// Version and Play billing status: lets Martin see on a phone why the
// supporter card is (or isn't) offered.
function AboutCard({ sup }) {
  const t = useT();
  const vc = wrapperVersionCode();
  const wrapper = !isTWA() ? t("aboutNotApp") : vc ? t("aboutWrapperCode", { vc }) : t("aboutWrapperOld");
  const c = sup && sup.check;
  const billing = !sup ? t("billingChecking")
    : !c ? t("billingUnknown")
    : c.reason === "ok" ? t("billingOk")
    : t("billing_" + c.reason, { pkg: c.pkg || "?" }) + (c.detail ? ` (${c.detail})` : "");
  return (
    <div className="setcard" style={{ marginTop: 16 }}>
      <h3>{t("aboutH")}</h3>
      <p className="setstate">{t("aboutWeb", { v: WEB_VERSION })}</p>
      <p className="setstate">{t("aboutWrapper", { w: wrapper })}</p>
      <p className={"setstate" + (c && c.reason === "ok" ? " ok" : "")}>{t("billingLine", { s: billing })}</p>
    </div>
  );
}

export default function Settings({ email, onSignOut, onFeedback, onHelp, usage, hasOwnKey, ownKeys, onSaveOwn, targetLang, onSave, onSaveTarget, onBack, missingAlbums, onBackfill, missingTitles, onBackfillTitles }) {
  const t = useT();
  const [sup, setSup] = useState(null);        // null = loading; { available, item, owned, check }
  useEffect(() => { let on = true; loadSupporter().then((x) => { if (on) setSup(x); }); return () => { on = false; }; }, []);
  const supporter = (sup && sup.owned) || isKnownSupporter();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [bfBusy, setBfBusy] = useState(false);
  const [bfMsg, setBfMsg] = useState("");
  const [btBusy, setBtBusy] = useState(false);
  const [btMsg, setBtMsg] = useState("");
  const left = trialLeft(usage);
  const fmt = (n) => { try { return n.toLocaleString(); } catch { return String(n); } };
  const save = async () => { if (!key.trim() || busy) return; setBusy(true); const ok = await onSave(key.trim()); setBusy(false); if (ok) setKey(""); };
  const remove = async () => { setBusy(true); await onSave(""); setBusy(false); };
  const runBackfill = async () => {
    if (bfBusy) return;
    setBfBusy(true); setBfMsg("");
    const { total, filled } = await onBackfill();
    setBfBusy(false); setBfMsg(t("albumsFilled", { filled, total }));
  };
  const runBackfillTitles = async () => {
    if (btBusy) return;
    setBtBusy(true); setBtMsg("");
    const { total, filled } = await onBackfillTitles();
    setBtBusy(false); setBtMsg(t("titlesDone", { filled, total }));
  };
  const ai = usage && usage.ai;
  return (
    <>
      <div className="rbar">
        <BackButton onClick={onBack} />
        <div className="ttl"><h2>{t("settings")}{supporter && <span className="supbadge">♥ {t("supporterBadge")}</span>}</h2><p>{t("settingsSub")}</p></div>
        {onHelp && <button type="button" className="topact" onClick={onHelp}><span aria-hidden="true">?</span> {t("help")}</button>}
      </div>
      <div className="editor">
        <div className="setcard" style={{ marginBottom: 16 }}>
          <h3>{t("translateInto")}</h3>
          <p className="setstate">{t("translateIntoBody")}</p>
          <select value={targetLang || "English"} onChange={(e) => onSaveTarget(e.target.value)}>
            {LANGS.map((l) => <option key={l.name} value={l.name}>{l.name}</option>)}
          </select>
        </div>
        <div className="setcard">
          <h3>{t("yourKey")}</h3>
          {hasOwnKey ? (
            <p className="setstate ok">{t("keySetOk")}</p>
          ) : left != null ? (
            <p className="setstate">{t("allowanceLeft", { songs: fmt(Math.floor(left / CHARS_PER_SONG)), chars: fmt(left) })}</p>
          ) : (
            <p className="setstate">{t("allowanceUnknown")}</p>
          )}
          <div className="keyexplain">
            <h4>{t("deeplWhatH")}</h4>
            <p>{t("deeplWhat")}</p>
            <p>{t("deeplSteps")}</p>
            <p className="keycard">{t("deeplCard")}</p>
            <p className="keywarn">{t("deeplWarn")}</p>
            <a className="findbtn" href={DEEPL_SIGNUP} target="_blank" rel="noreferrer">{t("getKeyFree")}</a>
          </div>
          <div className="pwfield">
            <input type={showKey ? "text" : "password"} value={key} placeholder={hasOwnKey ? t("enterNewKey") : t("pasteApiKey")}
              autoCapitalize="off" autoCorrect="off" spellCheck={false}
              onChange={(e) => setKey(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
            <button type="button" className="pweye" onClick={() => setShowKey((v) => !v)} aria-label={showKey ? t("hide") : t("show")}>{showKey ? t("hide") : t("show")}</button>
          </div>
          <div className="setbtns">
            <button className="save" onClick={save} disabled={busy || !key.trim()}>{busy ? t("keyChecking") : t("saveKey")}</button>
            {hasOwnKey && <button className="cancel" onClick={remove} disabled={busy}>{t("remove")}</button>}
          </div>
          <p className="hint2">{t("deeplHint")}</p>
        </div>

        <OwnKeyCard
          title={t("openaiKeyH")}
          has={!!ownKeys.openai}
          status={ownKeys.openai ? <p className="setstate ok">{t("openaiKeySetOk")}</p>
            : ai && typeof ai.limit === "number" ? <p className="setstate">{t("openaiTrial", { used: fmt(ai.used || 0), limit: fmt(ai.limit) })}</p>
            : null}
          what={t("openaiWhat")} steps={t("openaiSteps")} warn={t("openaiWarn")}
          signup={OPENAI_SIGNUP} signupLabel={t("openaiGetKey")}
          fields={[t("openaiPaste")]} hint={t("openaiHint")}
          onSave={([k]) => onSaveOwn("openai", k)} />

        <OwnKeyCard
          title={t("youtubeKeyH")}
          has={!!ownKeys.youtube}
          status={<p className={ownKeys.youtube ? "setstate ok" : "setstate"}>{ownKeys.youtube ? t("youtubeKeySetOk") : t("youtubeKeyNone")}</p>}
          what={t("youtubeWhat")} steps={t("youtubeSteps")} warn={t("youtubeWarn")}
          links={[[YOUTUBE_PROJECT, t("youtubeNewProject")], [YOUTUBE_SIGNUP, t("youtubeEnableApi")]]}
          fields={[t("youtubePaste")]} hint={t("openaiHint")}
          onSave={([k]) => onSaveOwn("youtube", k)} />

        <OwnKeyCard
          title={t("spotifyKeyH")}
          has={!!ownKeys.spotify}
          status={<p className={ownKeys.spotify ? "setstate ok" : "setstate"}>{ownKeys.spotify ? t("spotifyKeySetOk") : t("spotifyKeyNone")}</p>}
          what={t("spotifyWhat")} steps={t("spotifySteps")} warn={t("spotifyWarn")}
          signup={SPOTIFY_SIGNUP} signupLabel={t("spotifyGetKey")}
          fields={[t("spotifyIdPaste"), t("spotifySecretPaste")]} hint={t("openaiHint")}
          onSave={([id, secret]) => onSaveOwn("spotify", { id, secret })} />

        <OwnKeyCard
          title={t("auddKeyH")}
          has={!!ownKeys.audd}
          status={<p className={ownKeys.audd ? "setstate ok" : "setstate"}>{ownKeys.audd ? t("auddKeySetOk") : t("auddKeyNone")}</p>}
          what={t("auddWhat")}
          signup={AUDD_SIGNUP} signupLabel={t("auddGetKey")}
          fields={[t("auddPaste")]} hint={t("openaiHint")}
          onSave={([k]) => onSaveOwn("audd", k)} />

        <SupporterCard st={sup} setSt={setSup} />
        <AboutCard sup={sup} />

        {/* Account: moved here from the library's old ⋮ menu (Martin, 14 Dec 2026) */}
        {onSignOut && (
          <div className="setcard" style={{ marginTop: 16 }}>
            <h3>{t("accountH")}</h3>
            {email && <p className="setstate">{t("signedInAs", { email })}</p>}
            <div className="setbtns acctbtns">
              {onFeedback && <button type="button" className="cancel" onClick={onFeedback}><span aria-hidden="true">✉</span> {t("feedback")}</button>}
              {onHelp && <button type="button" className="cancel" onClick={onHelp}><span aria-hidden="true">?</span> {t("help")}</button>}
              <button type="button" className="cancel" onClick={onSignOut}><span aria-hidden="true">⎋</span> {t("signOut")}</button>
            </div>
          </div>
        )}

        {(missingAlbums > 0 || bfMsg) && (
          <div className="setcard" style={{ marginTop: 16 }}>
            <h3>{t("fixAlbumsH")}</h3>
            <p className="setstate">{t("fixAlbumsBody", { n: missingAlbums })}</p>
            <div className="setbtns">
              <button className="save" onClick={runBackfill} disabled={bfBusy || missingAlbums === 0}>
                {bfBusy ? t("fixAlbumsBusy") : t("fixAlbumsBtn")}
              </button>
            </div>
            {bfMsg && <p className="setstate ok">{bfMsg}</p>}
          </div>
        )}

        {(missingTitles > 0 || btMsg) && (
          <div className="setcard" style={{ marginTop: 16 }}>
            <h3>{t("transTitlesH")}</h3>
            <p className="setstate">{t("transTitlesBody", { n: missingTitles })}</p>
            <div className="setbtns">
              <button className="save" onClick={runBackfillTitles} disabled={btBusy || missingTitles === 0}>
                {btBusy ? t("transTitlesBusy") : t("transTitlesBtn")}
              </button>
            </div>
            {btMsg && <p className="setstate ok">{btMsg}</p>}
          </div>
        )}
      </div>
    </>
  );
}
