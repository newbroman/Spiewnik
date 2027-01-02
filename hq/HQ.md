# Śpiewnik: HQ

The app is **Śpiewnik – Learn by Song** (learn a language through song lyrics). Since 27 Dec 2026 it is run by the thread "Lead Śpiewnik" in Martin's Claude project, https://claude.ai/code/project/chan_01U9hkahu2oTTscT8CAhg2aQ . From 12 to 27 Dec it was run by the Hollingham Apps coordinator, https://claude.ai/code/session_0121bgnF35cFNyj9ZFQ27Qea . Before that (Oct to 12 Dec) by the chat https://claude.ai/code/session_01MRZxvFYCAw2rNqfan4hUor (archived); the handover is `hq/TAKEOVER.md`.

**This repo's `hq/` is the working record from 12 Dec.** The claude.ai project "Spiewnik" holds the older docs; copies of both are in `hq/project-docs/`.

**State on 27 Dec 2026** (the dated paragraphs below are history):
- Website: `main` `a709fc8`, live. Song ID by Shazam share or by the words, "moved" notice for the old app, version line in Help.
- Google Play (Console read by the coordinator, 27 Dec): `uk.newbroman.spiewnik` **2.0.7 (10)** public since 1 Jan 2027 (run 53110600245; Active in the Console about 08:31 UTC; 178 countries). Before it, 2.0.4 (7) since 30 Dec. Internal testing **2.0.7 (10)** since 1 Jan 2027 07:43 UTC (run 53108048720), open testing 2.0.3 (6). Old `app.spiewnik.twa`: closed testing only, **to be retired and gets no more updates** (Martin, 27 Dec); its testing is to be paused from about 5 Jan 2027 on his go.
- Android source: `android-native/` is the source of 2.0.7 (10). The next Play upload needs code 11 or higher.
- Stage E (website only inside the Play app) is **dropped**: Martin, 27 Dec, "Leave it open". The website stays open to everyone; the unused code is on `claude/sharp-pascal-s3owhn`.
- Sharing from Shazam fills in the search box (Martin, 27 Dec).
- Reloading with a song open reopens the song: merged on Martin's yes, live 27 Dec (PR 11, `hq/HANDOVER_2026-12-27_reload-song.md`).
- Design audit done: contrast, field names, tap areas, merged on Martin's yes, live 27 Dec (PR 12, `hq/HANDOVER_2026-12-27_accessibility.md`). Not tried on a phone or with a screen reader.
- Spotify links to songs, singles, albums and artists open without a Spotify app (playlists still need it): merged on Martin's yes with the privacy line, live 28 Dec (PR 15, `hq/HANDOVER_2026-12-28_spotify-links.md`). Not yet tried on the live site.
- Daily practice "Five minutes today" with the phone's own listening (2.0.5, code 8): merged on Martin's yes, website part live 30 Dec (PR 22), app part on Internal testing. Martin tried 2.0.5 on 31 Dec: nearly every spoken phrase was marked wrong on the Doogee. Gentler marking live 31 Dec and better listening in 2.0.6 (PR 26): Martin, 1 Jan, passed all three phrases on the Doogee and two of three on the Ulefone. 2.0.7 (PR 31, website part live 1 Jan 07:39 UTC) waits through a pause, stays silent until a tap and never listens to itself; Martin, 1 Jan: "spiewnik passed", and the Doogee's log agrees. "Say it again" shows a new mark (PR 33, website, live 1 Jan) (`hq/HANDOVER_2026-12-30_five-minutes-today.md`).
- Translation falls back from DeepL to Google and OpenAI, and the smart features move to OpenAI's new models before the old ones stop on 14 Jan and 26 Feb 2027 (PRs 28 and 29, `hq/HANDOVER_2027-01-01_translation-fallback.md`): merged on Martin's yes, live 1 Jan 01:53 UTC. Not yet tried against the real services.
- Welcome tour on the real screens, and the sample song's first verse in every language: merged on Martin's yes 2 Jan 2027 (PR 36, `hq/HANDOVER_2027-01-02_welcome-tour.md`). The setup (language, keys, players) added to it the same day, on Martin's yes (PR 38). Website only. Not tried on a phone.
- Untested on a phone: recognising by the words, the "moved" notice in the old app, the version line.
- Play Data safety, audio answers: checked 27 Dec, they cover the song clip sent to OpenAI (collected, not shared, processed ephemerally, optional, app functionality). No change needed. Martin confirmed on 1 Jan 2027 that they also cover the phone's own speech service.
- Baseline gaps (`BASELINE_CHECK.md` in the coordinator's repo, 24 Dec): it read the 2.0.0 source on `main`, so its "no inset handling" is wrong for 2.0.3. The Help version line is since done. Still open: one supporter product instead of three tiers, missing languages (bg, cy, nn, vi), no release workflow, no R8, Sign in with Google not in the privacy policy, no light theme.

**State on 12 Dec 2026**: source `fa87b9f` (+ this note) on `main`; website https://spiewnik-72w.pages.dev (Cloudflare Pages, deploys on push to `main`); old https://spiewnik-seven.vercel.app redirects there. New Play app `uk.newbroman.spiewnik`: internal testing, version code 1 (1.2.0) since 10 Dec; listing and 4 declarations unfinished. Old Play app `app.spiewnik.twa`: closed testing, to be retired. No Play products yet.

**12 Dec, later (app lead)**: Martin rethought the app (free + supporter fee, users' own keys, no song limit; see Decisions). Migration 003 (own keys) is live in Supabase since 12 Dec 23:21; stage B (own OpenAI key; trial 50 AI uses + 15,000 characters a month) **pushed live to `main` on Martin's go-ahead, 12 Dec**; stage C (own YouTube key and Spotify app, search on iTunes + Deezer, Discover on Deezer) **live 13 Dec** on Martin's yes; stage D code (supporter card, `/api/supporter`) **live 13 Dec** on Martin's yes. The card shows only in the Play app once the `supporter` product exists; purchases are acknowledged only once the secret `GOOGLE_SERVICE_ACCOUNT_JSON` is set (`hq/SUPPORTER_SETUP.md`). Privacy policy updated for own keys and the supporter purchase **live 13 Dec** on Martin's approval (stage F; listing and product text approved, for the coordinator to enter). Stage E (website gate) stays on the branch until the store page is public. 13 Dec: service account `spiewnik-play@spiewnik-play.iam.gserviceaccount.com` invited in Play Console (coordinator) and `GOOGLE_SERVICE_ACCOUNT_JSON` set in Cloudflare production (Martin); redeployed with a setup check, `GET /api/supporter`. Task 22 stage A done: wrapper 1.3.0 (code 2) with Play Billing, signed by Martin and **on internal testing since 13 Dec**; see `hq/HANDOVER_2026-12-12.md`.

**22 Dec (coordinator, branch `moved-notice`, not live)**: "moved" notice for the old Play app `app.spiewnik.twa`, as Martin decided on 21 Dec. A card at the top of every screen, only when the page was opened by the old TWA (launch referrer `android-app://app.spiewnik.twa`, kept in `sessionStorage` for the tab): "Get the new app" (market:// then the https Play page), "then uninstall this old version", "Not now" for the session. English and Polish. Never in the Kotlin app, the new package's TWA builds or a browser. Waiting for Martin's go to merge to `main` (live at once) and a check on a phone with the old app; see `hq/HANDOVER_2026-12-22.md`.

## How the project runs
- **Source**: `newbroman/Spiewnik` (**public**, checked 27 Dec 2026: no private details in it). Work on `feature/multiuser`, push to `main` and `feature/multiuser` together.
- **Website and API**: Vite + React in `src/`; API handlers in `api/`, run on Cloudflare through `functions/api/` + `cf/adapter.js`. Keys are Cloudflare project secrets: `OPENAI_API_KEY`, `DEEPL_API_KEY`, `YOUTUBE_API_KEY`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` (values with Martin and the providers, never here).
- **Accounts and data**: Supabase project `dojbhuzdgzkbvvdzxmqw` (free plan). Row-level security per user. Migrations in `supabase/migrations/`; Martin runs SQL in the Supabase SQL editor (no service-role key is held by any session).
- **Android**: the Kotlin app in `android-native/` (since 2.0.0; the Bubblewrap TWA in `android/` is retired), built, signed and sent to Play by `.github/workflows/release.yml` since 29 Dec, by hand and only on Martin's go (secrets on GitHub, set by Martin). Before that Martin signed on the L14; the upload key stays in `~/keys/spiewnik/`.
- **Google Play**: organisation account "Newbroman" (8053870073972052180), signed in as hollingham.apps@gmail.com. New app id 4975004249033725594; internal join link https://play.google.com/apps/internaltest/4701188667874603872 . Old app id 4974568418761508764; its testers come through the Google Group spiewnik-testers@googlegroups.com.
- **Limits** (shared keys): translation trial 15,000 characters per user per month (`TRIAL_CHARS`); AI 50 uses per user per month (`AI_LIMIT`). An own DeepL key removes the translation cap; an own OpenAI key has a safety ceiling of 1,000 a month.

## Rules for every session
- **Releases go only to `uk.newbroman.spiewnik`.** Never send a build, listing or release to `app.spiewnik.twa` (Martin, 27 Dec). Checked 27 Dec: `android-native/` and the one Play workflow (Store listing) name only the new package, and no workflow uploads builds. The old app opens the same website, so site updates still show in it, under the "moved" card.
- Design, scientific, legal and money decisions are Martin's: ask him. Factual corrections to records: make them and report.
- Nothing to Google Play and no user-visible change without Martin's go-ahead in that session (a push to `main` is live within a minute).
- No passwords, keys or signing details in the repo, docs or chat; say where they are kept. The keystore and its password are Martin's alone.
- In the Play Console a session cannot pick files or type passwords; Martin uploads, enters sign-in details and ticks declarations and terms.
- Commands for Martin's machine: exact lines to paste; long output through `tee <file>` with `${PIPESTATUS[0]}`; where possible read the result yourself.
- Commits end with `Co-Authored-By:` (model) and `Claude-Session:` (session link).

## Decisions
| Date | Decision | By |
|---|---|---|
| 2026-10-07 | A community app for learning any language through songs, not Polish only | Martin |
| 2026-11-23 | Multi-user on Supabase (email/password, private library per user); promoted to production | Martin |
| 2026-11-23 | Translation: DeepL Free with a small free trial per user, then bring-your-own DeepL key; translate into any language | Martin |
| 2026-11-23 | Publish on Google Play as a TWA (closed testing); F-Droid ruled out | Martin |
| 2026-11-24 | Monetisation planned: "Plus" subscription (pooled translation), optional one-time "Pro"; Stripe + Play (superseded 10 Dec) | Martin |
| 2026-11-27 | Feedback button goes to the Google Play listing | Martin |
| 2026-11-28 | Keep automatic lyric fetching and pasting; no tap-along/synced lyrics. Design-review changes shipped; Google sign-in via Google Cloud project "spiewnik" | Martin |
| 2026-11-28 | Side-by-side (columns) layout preferred, with a Columns/Stacked toggle | Martin |
| 2026-12-10 | New Play app `uk.newbroman.spiewnik` on Newbroman; old `app.spiewnik.twa` retired once the new one is live | Martin |
| 2026-12-10 | Subscription: 10 songs free; tiers Plus (own DeepL key) and Plus + Translation (Martin's key); £1.99 supporter product dropped; price and period to be set from the cost figures | Martin |
| 2026-12-10 | "Block the website": the site stops working outside the Play app; iPhone/desktop users lose access | Martin |
| 2026-12-10 | Considered a free bring-your-own-keys model; settled that the aim is to make money | Martin |
| 2026-12-10 | Hosting moved from Vercel to Cloudflare Pages (Vercel's free plan is non-commercial), auto-deploy from GitHub; keep the address spiewnik-72w.pages.dev | Martin |
| 2026-12-10 | Search/Discover on Deezer and iTunes; Spotify only for Premium users | Martin |
| 2026-12-12 | Śpiewnik moves under the Hollingham Apps coordinator; the old chat is archived | Martin |
| 2026-12-12 | **Rethink (supersedes 10 Dec money decisions)**: the app is **free with a supporter fee**; rely on users' own keys as much as possible: **own OpenAI key** as well as DeepL; **no song limit**; **own Spotify and YouTube API keys as options**. Wrapper 1.3.0 with Play Billing still needed (for the supporter product) | Martin |
| 2026-12-12 | Details of the rethink: supporter fee is a **one-off** in-app product (price his); a **smaller free trial** on his OpenAI and DeepL keys for users without their own (caps to be set); the **website stays blocked** outside the Play app; Spotify and YouTube **only with the user's own keys** (no fallback to his; Deezer and iTunes still find songs) | Martin |
| 2026-12-13 | Data safety: the **cautious** option: declare Financial info → Purchase history (collected, not stored/ephemeral, app functionality, not shared) for the supporter purchase, and mention users' saved keys under Other user-generated content (collected, stored, app functionality, not shared) | Martin |
| 2026-12-21 | Retire the old app `app.spiewnik.twa` the way the old Music of the Spheres app was: a "moved" screen on the page the old TWA loads, shown only inside the old app; no Play update | Martin |
| 2026-12-23 | "Identify a song playing nearby" with AudD on the user's own AudD token; the result fills the Add Song search, nothing is added automatically | Martin |
| 2026-12-23 | Song ID: **10 identifications per user per month** on his AudD token (Cloudflare secret `AUDD_API_TOKEN`; changed from 3 in total the same evening, as AudD has no free plan and users won't sign up), own key optional; privacy paragraph approved | Martin |
| 2026-12-23 | Song ID: AudD first, then automatic fallback by the words (Whisper + chat model) on the AI allowance | Martin |
| 2026-12-23 | Song ID: drop AudD; rely on the free Shazam app (open it from Add Song, share the result into Śpiewnik); keep recognition by the words (OpenAI) as the second option | Martin |
| 2026-12-27 | The website **stays open** outside the Play app (supersedes "Block the website" of 10 and 12 Dec) | Martin |
| 2026-12-27 | The old app `app.spiewnik.twa` is to be retired: no further updates go to it. The correct app is `uk.newbroman.spiewnik` | Martin |

- 23 Dec: store listing made searchable and translated (proposal), approved without the full-songs line and sent 23 Dec (Actions > Store listing).

## Waiting for Martin (27 Dec)
- From about 5 Jan 2027: his go to pause the old app's closed testing.
- Optional: delete the unused Cloudflare secret `AUDD_API_TOKEN`; revoke the old OpenAI key "Śpiewnik".

## Session register
| Date | Session | Where | Purpose | Status |
|---|---|---|---|---|
| 2026-10 → 12-12 | Śpiewnik chat (session_01MRZxvFYCAw2rNqfan4hUor) | claude.ai cloud, linked to the L14 | Built the app (single-user → multi-user), Play closed testing for `app.spiewnik.twa`, the new app `uk.newbroman.spiewnik`, the move to Cloudflare | **handed over 12 Dec**. Last code commit `fa87b9f` (10 Dec). Last act: `hq/TAKEOVER.md`, `hq/HQ.md`, `hq/project-docs/`, `android/gen.mjs` |
| 2026-12-12 → | **Hollingham Apps coordinator** (session_0121bgnF35cFNyj9ZFQ27Qea) | claude.ai cloud, linked to the L14 | Runs Śpiewnik from `hq/` | handed over 27 Dec |
| 2026-12-12 → | **Śpiewnik app lead** (session_0121bgnCaep9VPVXhHLJJCDR) | claude.ai cloud | App lead under the coordinator (`LEADS.md` in `newbroman/hollingham-apps-hq`): code, builds, records. First: task 22 stage A. Last: 2.0.3 (code 6) | replaced 27 Dec |
| 2026-12-23 | Śpiewnik feature session, under the coordinator (session_0121bgnF35cFNyj9ZFQ27Qea) | claude.ai cloud | "Identify a song" on branch `feature/song-id`; not merged, not live; see `hq/HANDOVER_2026-12-23-song-id.md` | done, waits for Martin |
| 2026-12-27 → | **Lead Śpiewnik** (thread in https://claude.ai/code/project/chan_01U9hkahu2oTTscT8CAhg2aQ) | claude.ai project | Runs Śpiewnik; brought the 2.0.3 Android source and its records to `main` | open |
