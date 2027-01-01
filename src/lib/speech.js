// ============================================================================
//  Reading a line aloud (Practice → Listen).
//
//  In the Android app the phone's own text-to-speech speaks, through the app
//  (android-native/, Speech.kt, from 2.0.4): a WebView has no speechSynthesis.
//  In a browser the browser's speechSynthesis speaks.
//
//  say() resolves once the voice starts, and rejects with an Error whose
//  message is the i18n key to show: sayOldApp, sayNoVoice, sayFailed or
//  sayNoBrowser. It never fails silently.
// ============================================================================
import { isNativeApp, nativeCall } from "./native.js";

// Quick taps on Listen: the first plays at normal speed, the second at 0.75, the third (and any more) at 0.5.
// "Five minutes today" is slower: 0.75, a half, a third (Martin, 31 Dec 2026).
const RATES = [1, 0.75, 0.5], TAP_MS = 400;
export const SLOW_RATES = [0.75, 0.5, 0.33];
export function nextTap(last, now, rates = RATES) {
  const n = last && now - last.at < TAP_MS ? Math.min(last.n + 1, rates.length) : 1;
  return { n, at: now, rate: rates[n - 1] };
}

const START_MS = 5000;   // a browser voice that hasn't started by then isn't coming
let current = null;      // keeps the utterance alive: Chrome can drop one nobody holds

const synthOf = () => (typeof window !== "undefined" && window.speechSynthesis) || null;

function browserSay(text, lang, rate, missing) {
  const synth = synthOf();
  if (!synth || typeof SpeechSynthesisUtterance === "undefined") return Promise.reject(new Error(missing));
  return new Promise((resolve, reject) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang; u.rate = rate;
    const v = synth.getVoices().find((x) => x.lang && x.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
    if (v) u.voice = v;
    const timer = setTimeout(() => reject(new Error(v ? "sayFailed" : "sayNoVoice")), START_MS);
    const ok = () => { clearTimeout(timer); resolve(); };
    u.onstart = ok; u.onend = ok;
    u.onerror = (e) => {
      // a newer tap, or leaving the page, stopped it: not a fault
      if (e.error === "canceled" || e.error === "interrupted") return ok();
      clearTimeout(timer);
      reject(new Error(/^(language|voice)-unavailable$/.test(e.error) || !v ? "sayNoVoice" : "sayFailed"));
    };
    current = u;
    try { synth.cancel(); synth.speak(u); } catch { clearTimeout(timer); reject(new Error("sayFailed")); }
  });
}

export async function say(text, lang, rate) {
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return; // nobody is looking: stay quiet
  if (!isNativeApp()) return browserSay(text, lang, rate, "sayNoBrowser");
  try { await nativeCall("speak", text, lang, rate); }
  catch (e) {
    // App versions before 2.0.4 don't know "speak"
    if (e.name === "NotSupportedError") return browserSay(text, lang, rate, "sayOldApp");
    throw new Error(e.name === "no_voice" || e.name === "no_engine" ? "sayNoVoice" : "sayFailed");
  }
}

export function stopSaying() {
  current = null;
  try { synthOf()?.cancel(); } catch {}
  if (isNativeApp()) nativeCall("speakStop").catch(() => {});
}
