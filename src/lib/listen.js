// ============================================================================
//  Hearing one spoken answer, for "Five minutes today".
//
//  In the Android app (from 2.0.5) the phone's own speech service listens,
//  inside the app and without Google's window (Ear.kt): free, no allowance.
//  In a browser, or where the phone can't, the answer is recorded and
//  transcribed by /api/ai as in Practice (the AI allowance), or else heard by
//  the browser's own recogniser.
//
//  listenOnce() gives { heard, finish, cancel }. `heard` resolves with the
//  possible texts, best first, or null when cancelled; it rejects with an
//  Error whose message is an i18n key, or "cap" (allowance used up; already
//  announced).
// ============================================================================
import { apiHeaders } from "../supabase.js";
import { isNativeApp, nativeAsk, nativeCall, nativeInfo } from "./native.js";
import { blobToBase64 } from "./practice.js";
import { aiCapHit } from "./util.js";

const LONGEST_MS = 15000, READY_MS = 1000;
const NATIVE = { denied: "earDenied", silence: "earSilence", network: "earNetwork" };
const WebRec = () => (typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition)) || null;

let engine; // what the server offers, asked once
const serverHears = () => (engine ||= fetch("/api/ai", { headers: apiHeaders() }).then((r) => r.json()).then((j) => !!(j && j.configured)).catch(() => { engine = null; return false; }));

function browserHears(bcp, ctl, live) {
  return new Promise((resolve, reject) => {
    const rec = new (WebRec())(); let texts = [];
    ctl.finish = () => { try { rec.stop(); } catch {} };
    ctl.stop = () => { try { rec.abort(); } catch {} };
    rec.lang = bcp; rec.maxAlternatives = 5;
    rec.onstart = live;
    rec.onresult = (e) => { texts = [...e.results[0]].map((x) => x.transcript); };
    rec.onerror = (e) => reject(new Error(e.error === "not-allowed" ? "earDenied" : e.error === "network" ? "earNetwork" : "earSilence"));
    rec.onend = () => resolve(texts);
    rec.start();
  });
}

async function record(ctl, live) {
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { throw new Error("earDenied"); }
  let ctx, watch, cap;
  try {
    if (ctl.cancelled) return null;
    const mime = ["audio/webm", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m)) || "";
    const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined), chunks = [];
    const stop = () => { if (mr.state !== "inactive") mr.stop(); };
    ctl.finish = stop; ctl.stop = stop;
    const ended = new Promise((resolve) => { mr.onstop = resolve; });
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.start(); live();
    cap = setTimeout(stop, LONGEST_MS);
    try { // stop once the speaker has talked and then fallen silent
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = ctx.createAnalyser(); an.fftSize = 2048; ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.fftSize); let spoke = false, quiet = 0;
      watch = setInterval(() => {
        an.getByteTimeDomainData(buf);
        const rms = Math.sqrt(buf.reduce((s, x) => s + ((x - 128) / 128) ** 2, 0) / buf.length);
        if (rms > 0.025) { spoke = true; quiet = 0; } else if (spoke && (quiet += 100) >= 1300) stop();
      }, 100);
    } catch {}
    await ended;
    return new Blob(chunks, { type: mime || "audio/webm" });
  } finally {
    clearTimeout(cap); clearInterval(watch); try { ctx && ctx.close(); } catch {}
    stream.getTracks().forEach((t) => t.stop());
  }
}

async function serverText(blob, bcp, tr) {
  let r;
  try {
    r = await fetch("/api/ai?op=transcribe", {
      method: "POST", headers: { "Content-Type": "application/json", ...apiHeaders() },
      body: JSON.stringify({ audio: await blobToBase64(blob), mime: blob.type, language: bcp.slice(0, 2) }),
    });
  } catch { throw new Error("earNetwork"); }
  if (aiCapHit(r, tr)) throw new Error("cap");
  if (!r.ok) throw new Error("earFailed");
  return [((await r.json()).text || "").trim()];
}

/**
 * `expect`: the right answers, which the phone listens out for (from 2.0.6).
 * `onState` gets "live" (speak now) and "checking". "live" must not come early: words said before the microphone is on are lost.
 */
export function listenOnce({ bcp, expect = [], tr, onState }) {
  const ctl = { cancelled: false, finish() {}, stop() {} };
  const live = () => { if (!ctl.cancelled) onState("live"); };
  const run = async () => {
    if (isNativeApp()) {
      ctl.finish = () => { nativeCall("listenFinish").catch(() => {}); };
      ctl.stop = () => { nativeCall("listenCancel").catch(() => {}); };
      // 2.0.5 doesn't say when it is ready: give a slow phone a second
      const wait = (nativeInfo()?.versionCode || 0) < 9 ? setTimeout(live, READY_MS) : 0;
      try { return await nativeAsk("listen", [bcp, expect], (ev) => { if (ev === "ready") live(); }); }
      catch (e) { if (NATIVE[e.name]) throw new Error(NATIVE[e.name]); if (e.name === "cancelled") ctl.cancelled = true; }
      finally { clearTimeout(wait); }
      // An older app, or a phone whose speech service can't do this language: as in a browser
      ctl.finish = ctl.stop = () => {};
    }
    if (ctl.cancelled) return null;
    if (await serverHears()) {
      const blob = await record(ctl, live);
      if (ctl.cancelled || !blob) return null;
      if (!blob.size) throw new Error("earSilence");
      onState("checking");
      return serverText(blob, bcp, tr);
    }
    if (WebRec()) return browserHears(bcp, ctl, live);
    throw new Error("earNone");
  };
  const heard = run().then((texts) => {
    if (ctl.cancelled) return null;
    const said = (texts || []).filter((x) => x && x.trim());
    if (!said.length) throw new Error("earSilence");
    return said;
  }).catch((e) => { if (ctl.cancelled) return null; throw /^(ear|cap)/.test(e.message) ? e : new Error("earFailed"); });
  return { heard, finish: () => ctl.finish(), cancel: () => { ctl.cancelled = true; ctl.stop(); } };
}
