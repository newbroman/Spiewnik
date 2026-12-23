// ============================================================================
//  A song shared from the Shazam app → an "Artist/Title" search (Martin, 23 Dec
//  2026: song identification relies on the free Shazam app; the user taps Share
//  there and picks Śpiewnik). The share arrives as /share?title=&text=&url=
//  (Android: title = the share subject).
//
//  Shazam's share format is NOT confirmed on a phone, so several shapes are
//  accepted. Pure functions: scripts/test-shazam-share.mjs.
// ============================================================================

const SHAZAM_PKG = "com.shazam.android";
export const SHAZAM_MARKET_URL = "market://details?id=" + SHAZAM_PKG;
export const SHAZAM_PLAY_URL = "https://play.google.com/store/apps/details?id=" + SHAZAM_PKG;
export const SHAZAM_WEB_URL = "https://www.shazam.com/apps";

const URL_RE = /https?:\/\/[^\s<>"]+/gi;

// shazam.com (any subdomain) or its short links, shz.am.
export function isShazamUrl(u) {
  return /^https?:\/\/([a-z0-9-]+\.)*(shazam\.com|shz\.am)([/?#:]|$)/i.test(String(u || ""));
}

const tidy = (s) => String(s || "").replace(/\s+/g, " ").trim();
const noUrls = (s) => tidy(String(s || "").replace(URL_RE, " ")).replace(/\s*[:\-–—|]+$/, "");
const unquote = (s) => tidy(s).replace(/^["“”„«‘']+|["“”»’']+$/g, "");
const clip = (s) => tidy(s).slice(0, 200);

// "<Title> by <Artist>", with the English lead-ins and endings around it.
// Returns "Title Artist" or "".
function byPhrase(line) {
  const s = noUrls(line)
    .replace(/^(i\s+)?(just\s+)?(used\s+shazam\s+to\s+(discover|find|identify)|discovered|found|shazamed)\s*:?\s+/i, "")
    .replace(/^(check out|listen to)\s*:?\s+/i, "")
    .replace(/[.!]$/, "")
    .replace(/\s*(\b(on|with|using|via)\s+|[-–—|]\s*)shazam$/i, "")
    .replace(/[,.!]$/, "");
  // Still mentions Shazam: a sentence we don't understand (another language).
  if (/shazam/i.test(s)) return "";
  const m = /^(.+)\s+by\s+(.+)$/i.exec(s);       // the LAST " by ": "Stand by Me by …"
  return m ? clip(`${unquote(m[1])} ${unquote(m[2])}`) : "";
}

// "<Title> - <Artist>" on its own (a subject line, or a bare text).
function dashPair(line) {
  const s = noUrls(line).replace(/\s*[-–—|]\s*shazam$/i, "");
  if (/shazam/i.test(s)) return "";
  const parts = s.split(/\s+[-–—|]\s+/).map(unquote).filter(Boolean);
  return parts.length >= 2 ? clip(parts.join(" ")) : "";
}

// shazam.com/track/<id>/<slug> or /song/<id>/<slug> (maybe after a locale) → words.
function fromSlug(u) {
  let path = "";
  try { path = new URL(u).pathname; } catch { return ""; }
  const m = /\/(?:track|song)\/\d+\/([^/]+)/i.exec(path);
  if (!m) return "";
  let slug = m[1];
  try { slug = decodeURIComponent(slug); } catch {}
  return clip(slug.replace(/[-_+]+/g, " "));
}

// A share → the search text, or null when it isn't from Shazam (the caller then
// treats it as before). "" means: from Shazam, but nothing to search for.
export function parseShazamShare({ title = "", text = "", url = "" } = {}) {
  const all = [url, text, title].join(" ");
  const links = (all.match(URL_RE) || []).filter(isShazamUrl).map((u) => u.replace(/[)\].,;!?]+$/, ""));
  if (!links.length && !/shazam/i.test(all)) return null;

  const lines = [...String(text || "").split(/\n+/), title];
  for (const l of lines) { const q = byPhrase(l); if (q) return q; }
  for (const l of [title, ...String(text || "").split(/\n+/)]) { const q = dashPair(l); if (q) return q; }
  for (const u of links) { const q = fromSlug(u); if (q) return q; }
  // Nothing recognised: the raw text without its links.
  const raw = noUrls(text);
  if (raw) return clip(raw);
  const subject = noUrls(title);
  return /^shazam$/i.test(subject) ? "" : clip(subject);
}
