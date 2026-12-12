# Copy of the claude.ai project doc `claude/play-store-listing.md` (project "Spiewnik"), taken 12 Dec 2026

> Copied into the repo because the coordinator cannot open claude.ai projects. **Historical**: it
> describes the OLD app `app.spiewnik.twa` (25 Nov) and the old Vercel address. The current state
> is in `hq/TAKEOVER.md` and `hq/HQ.md`. Kept for the listing copy and the Data safety answers,
> which the new app `uk.newbroman.spiewnik` reuses.

---

# Śpiewnik — Play Store submission pack

**STATUS (25 Nov 2026): APPROVED & live to testers.** The first submission was approved — the
closed test ("Closed testing – Alpha", release 2 / 1.0.0) is **Available to selected testers**.
App: **Śpiewnik – Learn by Song**, package `app.spiewnik.twa`, versionCode 2, developer "newbroman".

> ✅ **Two console updates now STAGED (25 Nov) — waiting on Martin to submit:**
> Both changes are saved and sit in **Publishing overview → "Submit 2 changes for review"**.
> Managed publishing is off; quick checks were running. **Martin clicks "Submit for review"** to send them.
> 1. **Data safety** — DONE. Added **Voice or sound recordings** (Audio files): Collected = Yes,
>    processed **ephemerally** (not stored), **optional**, purpose **App functionality**, **not shared**
>    (OpenAI is a processor). Email/User IDs/user-generated content unchanged; "no data shared with
>    third parties" and "encrypted in transit" preserved.
> 2. **Store listing full description** — DONE. The revised copy below is now the default listing's
>    full description (1,514 chars), staged for review.
>
> ✅ Privacy policy (`/privacy.html`) updated (25 Nov): names OpenAI + DeepL + Deezer, describes the
> audio/text processing, and now states operator administrative access honestly.

## Tester recruitment — Google Group (self-serve)
- **Group:** Śpiewnik Testers — `spiewnik-testers@googlegroups.com`
  - Join page: **https://groups.google.com/g/spiewnik-testers** ("Anyone can join", no approval)
- **Play opt-in link (open on Android):** **https://play.google.com/apps/testing/app.spiewnik.twa**
- **Public store listing:** https://play.google.com/store/apps/details?id=app.spiewnik.twa (testers only until production)
- **Tester flow = join group FIRST, then opt-in link works** (~5–10 min to register).
- Closed-testing track → Testers tab set to **Google Groups** = the group above.
  Feedback channel: `martin.hollingham+spiewnik@gmail.com`.
- Recruitment: r/languagelearning "Share your resources" thread, r/learnpolish (mod permission
  first — rule 2), r/languagelearningmusic. MOTS lesson: real risk is **engagement/feedback
  quality**, not raw tester count.

What's LEFT (as of 25 Nov; superseded by the move to the new app):
1. ✅ ~~Update Data Safety~~ — DONE, staged 25 Nov.
2. ✅ ~~Update the store listing full description~~ — DONE, staged 25 Nov.
3. **Submit staged changes for review** — Publishing overview → "Submit 2 changes for review" → Martin clicks it.
4. **Recruit → 12 testers opted-in for 14 continuous days** to unlock PRODUCTION.
5. Then create a **Production** release and roll out.

---

## Reference — Data Safety answers (ENTERED in console 25 Nov)

**Previously submitted (now superseded):** Email + User IDs + "Other user-generated content"
(saved songs/lyrics); **No** sharing; no ads ID; no location; deletion URLs → `/delete-account.html`.

**Declaration now in place:**
- **Audio → "Voice or sound recordings"**: Collected = **Yes**; Purpose = **App functionality**;
  Processed ephemerally / **not stored**; Optional (only when the user uses pronunciation practice
  or voice search). Shared = **No** (OpenAI is a service provider processing on our behalf).
- **App activity / "Other user-generated content"** (search text, saved songs/lyrics): Collected =
  Yes; App functionality; lyrics stored in the user's own library, search text not stored.
  Shared = No (DeepL/OpenAI are processors).
- **Email + User IDs**: unchanged (account mgmt, required, encrypted in transit, not shared).
- No ads ID, no location, no financial/health/gov data. Deletion URLs unchanged.
- Processors now in use: **DeepL** (translation), **OpenAI** (Whisper voice→text; text for AI
  suggestions, emoji, lyric tidy/extract), **Spotify/iTunes/Deezer** (search + playback match),
  **YouTube** (playback match), **lyrics.ovh + public lyric pages** (lyric lookup/extract).

(12 Dec note: the old app's Data safety preview, read on 10 Dec, shows Personal info → "App
functionality, Account management" and an App activity item marked "Analytics". Check the old
app's answers before copying them; the quickest copy is Data safety → Export to CSV on the old app,
Import from CSV on the new one.)

---

## Reference — store listing copy

**App name:** `Śpiewnik – Learn by Song` (24/30)

**Short description (73/80):**
> Learn any language by reading song lyrics side by side with a translation.

**Full description (1,514 chars; copied unchanged to the new app on 10 Dec):**
> Śpiewnik turns songs into language lessons. Build your own private library of songs in any
> language and study each one with the original lyric and a translation lined up side by side,
> line for line.
>
> • Any artist, any language. Search by title, artist, theme or voice — or ask AI for ideas — then
>   tap "Get lyrics" and the app finds and fills them in for you. Your library organises by
>   language, artist and album.
> • Side-by-side study. The original and its translation sit in two aligned columns so you can
>   follow the meaning line by line.
> • Immersive mode. Hide the translation and read the song in its own language, revealing a line's
>   meaning only when you're stuck — with optional emoji anchors for each line.
> • Auto-translate. Line-by-line translation into your chosen language. Everyone gets a few free
>   translations; add your own free DeepL key to carry on with your own quota.
> • Playback. Each song resolves on YouTube and Spotify, with the player pinned above the lyrics
>   and teleprompter-style auto-scroll. Slow any line down to half speed.
> • Pronunciation practice. Hear a line, say it back and get a per-word match score — and record
>   yourself to hear it back.
> • A localised interface in 20 languages, with an English fallback.
>
> Your library is private to your account. No ads, no tracking.
>
> Note: Śpiewnik does not include any lyrics. You add lyrics to your own private library for
> personal study, and automatic translations are a rough first draft to correct by hand —
> which is where the learning happens.

**Category:** Education · **Privacy (old):** `https://spiewnik-seven.vercel.app/privacy.html`
(now `https://spiewnik-72w.pages.dev/privacy`)

---

## App limits (shared keys, funded by operator)
- **Translations (DeepL):** shared-key trial of 60,000 characters per user per month
  (`TRIAL_CHARS` in `api/translate.js`); optional bring-your-own DeepL key removes the cap.
- **Smart features (OpenAI):** 500 actions / month / user (`AI_LIMIT` in `api/_aicap.js`). Friendly
  "reached this month's limit" toast on 429.

## Possible future feature — audio song recognition ("Shazam for Śpiewnik")
Point the phone at a playing track, identify it, auto-fill the YouTube + lyric searches. Use
**AudD** or **ACRCloud** via a new proxy. Would add another processor to Data Safety.
