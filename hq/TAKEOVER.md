# Śpiewnik HQ: takeover note, 12 Dec 2026

To: the Hollingham Apps coordinator, https://claude.ai/code/session_0121bgnF35cFNyj9ZFQ27Qea (linked to Martin's L14).
From: the outgoing Śpiewnik chat, https://claude.ai/code/session_01MRZxvFYCAw2rNqfan4hUor (Martin is archiving it).
Martin asked on 12 Dec for Śpiewnik to move under the coordinator. From now on **you run Śpiewnik**. The old chat should not be used for it again.

## What Śpiewnik is
"Śpiewnik – Learn by Song": learn a language through song lyrics. Each user keeps a private library of songs (any artist, any language). The original lyric and a translation sit side by side, line for line. Around that: tap-to-reveal and immersive mode (hide the translation), emoji anchors per line, pronunciation practice (Whisper), vocabulary and spaced-repetition review, cloze practice, YouTube/Spotify playback with auto-scroll, and song finding (search, AI suggestions, voice search, Discover: artist → albums → tracks, an AI lyric finder that reads public lyric pages). Interface in 20 languages with an English fallback.

It is a **web app** (Vite + React) with serverless API functions, Supabase for accounts and data, and a thin Android wrapper (a Bubblewrap Trusted Web Activity, TWA) for Google Play. The Android app has no code of its own: it opens the website full screen.

## State today (12 Dec 2026, checked in the Play Console at about 11:55)
| Place | State |
|---|---|
| Source, `newbroman/Spiewnik`, branch `main` (work is done on `feature/multiuser` and pushed to both) | `fa87b9f` "assetlinks: add Play app-signing key for uk.newbroman.spiewnik" plus the commit that added this note |
| Website (production) | **https://spiewnik-72w.pages.dev** on Cloudflare Pages, project `spiewnik` in Martin's Cloudflare account (hollingham.apps@gmail.com). Builds and deploys itself on every push to `main` (`npm run build`, output `dist`, functions in `functions/`). Moved from Vercel on 10 Dec. |
| Old website | https://spiewnik-seven.vercel.app now **redirects (307)** every path to the Cloudflare address (`vercel.json`). The Vercel project `newbroman/spiewnik` still builds on each push; it only serves the redirect. |
| **New Play app** `uk.newbroman.spiewnik` (app id 4975004249033725594), organisation account "Newbroman" (ID 8053870073972052180) | **Internal testing: version code 1 (1.2.0), published 10 Dec about 23:27 UK**, testers = the email list "Whichway testers". Join link: https://play.google.com/apps/internaltest/4701188667874603872 . Shown to testers as "uk.newbroman.spiewnik (unreviewed)" until the listing is reviewed. No other track. Last updated 10 Dec; nothing changed since. |
| **Old Play app** `app.spiewnik.twa` (app id 4974568418761508764), same account | Closed testing (Alpha), testers via the Google Group spiewnik-testers@googlegroups.com. Release 2 (1.0.0) approved 25 Nov; a 1.1.0 (version code 3) build was made 28 Nov (whether it was rolled out was not re-checked). 7 acquisitions, 3 monthly active devices. **To be retired**: retitle "(old)" and unpublish once the new app is live (the other chat's plan). It now opens the website with a browser address bar, because it is tied to the old Vercel address. |
| Play products | **None.** No subscription or one-time product exists yet on either app. |
| Supabase | project `dojbhuzdgzkbvvdzxmqw` ("spiewnik", newbroman's org, free plan). Site URL = https://spiewnik-72w.pages.dev; redirect allow-list has the Cloudflare address and `*.spiewnik-72w.pages.dev`, plus the old Vercel ones and localhost. |
| Google Cloud | project `spiewnik-516116`: the OAuth client "Spiewnik web (Supabase)" for Google sign-in. |

## Rules (Martin's)
- Design, scientific, legal and money decisions are Martin's: ask him. Factual corrections to records: make them and report.
- Nothing to Google Play, and no change to what users see, without Martin's go-ahead in that session. (Pushing to `main` deploys the live site at once.)
- No passwords, API keys, keystore passwords or signing details in the repo, the docs or chat. Keys live in Cloudflare (project secrets) and Vercel (old, marked Sensitive); passwords and the keystore password in Martin's KeePassXC vault (`~/Drive/99 Vault/vault.kdbx` on the L14).
- The upload keystore is Martin's alone: `~/keys/spiewnik/android.keystore` on the L14. Martin runs the signing himself and types the password; sessions never read or copy the key.
- A session cannot pick files or type passwords in the Play Console; Martin uploads bundles and graphics, enters reviewer sign-in details, and ticks declarations and terms boxes himself.
- On the L14: projects in `~/projects/<name>/`, keys only in `~/keys/<app>/` and KeePassXC.
- How Martin likes to work: iterative, direct, practical; exact commands to paste for his machine; long output through `tee <file>` with `${PIPESTATUS[0]}`; prefer setups where the session can read the result itself; mechanical jobs can go to cheaper subagents.
- Commits end with a `Co-Authored-By:` line for the model and a `Claude-Session:` line with the session link.

### Product decisions still standing (10 Dec)
- Rebuild on Newbroman as a new app (`uk.newbroman.spiewnik`), keep the title "Śpiewnik – Learn by Song", retire `app.spiewnik.twa`.
- **Money**: the aim is to make money. A subscription: **10 songs free**, then two tiers, **Plus** (unlimited songs; translation with the user's own DeepL key) and **Plus + Translation** (unlimited songs and translation on Martin's key). One subscription at a time; Play handles upgrades and downgrades. The **£1.99 supporter product is dropped**. Price and period not yet set (cost figures below).
- **"Block the website"**: Martin chose "the website stops outside the app". In a normal browser the site should show "Get it on Google Play" instead of the library; iPhone and desktop users lose access (he said yes to that).
- Songs already in a library are never locked; a lapsed subscriber keeps every song but cannot add more.
- **Hosting moved to Cloudflare** because Vercel's free plan is non-commercial only; the address `spiewnik-72w.pages.dev` is kept (no custom domain).
- **Search and Discover move to Deezer and iTunes** (no keys); Spotify offered only to users with Spotify Premium (since Feb 2026 Spotify developer apps need Premium and allow 5 users).

## How to make a release
### Website (most changes)
1. Work on `feature/multiuser`, `git fetch` first and rebase if `main` moved. `npm ci && npm run build` must pass.
2. Push to both: `git push origin feature/multiuser:main feature/multiuser`. Cloudflare builds and deploys within about a minute; Vercel builds the redirect.
3. Check live: the bundle name in `https://spiewnik-72w.pages.dev/` changes (`assets/index-<hash>.js`); for API-only changes, call the endpoint (unauthenticated calls answer `{"error":"Unauthorized"}`). The page updates itself on users' devices (service worker, immediate update and reload).
4. A commit message containing `[skip ci]` skips the Cloudflare build.

### Android bundle (only when the wrapper changes: new address, Play Billing, icon, version)
1. In a scratch folder outside the repo: copy `android/gen.mjs`, `npm i @bubblewrap/core@1`, then `VC=<new code> VN=<name> node gen.mjs`. It reads the live web manifest and writes `./project`. For Play Billing, set `m.features = { playBilling: { enabled: true } }` in `gen.mjs` first.
2. Build unsigned: needs a JDK and the Android SDK (`platforms;android-36`, `build-tools;35.0.0`; Google's download hosts are reachable from the cloud workspace). In `project/`: `echo "sdk.dir=<sdk>" > local.properties && ./gradlew bundleRelease`. Output `app/build/outputs/bundle/release/app-release.aab`.
3. Put it on the L14 as `~/projects/Spiewnik/android-newbroman/spiewnik-uk.newbroman-<VN>-vc<VC>-unsigned.aab`. **Use a fresh file name** when copying through the bridge (see Gotchas), and check the copy's checksum on the L14.
4. Martin signs on the L14 with `~/projects/Spiewnik/android-newbroman/sign.sh` (pass `KS=~/keys/spiewnik/android.keystore`). Update the `IN`/`OUT` names in `sign.sh` for the new version first. The script refuses a bundle that does not open `spiewnik-72w.pages.dev`, signs with jarsigner (Martin types the password), and checks the signature is the upload key (SHA-256 `88:94:93…BA:6C`; full value in `public/.well-known/assetlinks.json`), writing `fingerprint.txt` you can read.
5. Martin uploads the signed `.aab` in Play Console (Test and release → the track → Create new release). If Play says "Version code N has already been used", the bundle is in the library already: use "Add from library". Release notes go between `<en-US>` tags. Internal testing publishes at once; open/closed testing go through Publishing overview and a review.
6. If the package or signing key changes, add the fingerprint to `public/.well-known/assetlinks.json` and push; check with `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://spiewnik-72w.pages.dev&relation=delegate_permission/common.handle_all_urls`.

## Where things are in the code
- `src/App.jsx`: the router (`go(view, params)`, `back()`; views rendered as `{view === "x" && …}`), song creation (`createSong`, with a `stay` flag used by Discover), auth gate.
- `src/views/*.jsx`: one file per screen. `ListView` (library), `AddSong` (search, AI suggestions, voice search, lyric finder, paste a link), `Discover` (artist → albums → tracks → add), `Reader` (side-by-side lyrics, player, auto-scroll with a run-out spacer and end detection), `Editor`, `Practice`, `Cloze`, `Review`/`Vocab`/`Stats` (learning), `Settings` (own DeepL key, translate-into language, backfills), `Feedback` (opens the Play listing of whichever package launched the app), `Auth`, `Welcome`, `TourOverlay`, `Help`.
- `src/lib/`: `local.js` (`isTWA()` from the `android-app://` referrer and `playPackage()`), `translate.js`, `learning.js`/`srs.js`/`practice.js`, `offlineCache.js`, `shareList.js`, `toast.js`, `i18nContext.js`. `src/i18n.js`: interface strings; English is the base and the fallback for missing keys (toast keys `t…` resolve through `t()` too). `src/main.jsx`: service-worker self-update.
- `api/*.js`: the API, written as Vercel-style `handler(req, res)`. `functions/api/*.js` are one-line wrappers that run the same handlers on Cloudflare through `cf/adapter.js` (copies Cloudflare env/secrets into `process.env`, builds `req`/`res`). **Add a new endpoint in both places.** Endpoints: `ai` (all OpenAI work, by `op`: findlyrics, extract, tidy, suggest, illustrate, gloss, transcribe…), `translate` (DeepL, Google fallback; `op: usage`), `lyrics` (lyrics.ovh), `search` (Spotify + iTunes + Deezer), `resolve` (Spotify/YouTube links, albums and playlists; `?artist=` and `?albumId=` for Discover), `spotify`, `youtube` (`?title=&artist=`). Helpers start with `_`: `_auth.js` (Supabase JWT), `_aicap.js` (`AI_LIMIT = 500` per user per month), `_safefetch.js` (fetches lyric pages safely; Node path on Vercel, DNS-over-HTTPS + fetch on Cloudflare), `_supa.js`, `_lru.js`.
- `api/translate.js`: `TRIAL_CHARS = 60000` characters per user per month on the shared key; an own DeepL key removes the cap.
- `supabase/migrations/`: `001_usage_and_entitlements.sql` (usage counters; `entitlements` table, plan + `valid_until`, writable only by the server: the base for the subscription), `002_learning.sql`. Songs are inserted **from the browser straight into Supabase** (`from("songs")`), so the 10-song limit must be a database rule (an insert trigger), not an API check.
- `public/`: `privacy.html`, `delete-account.html` (Cloudflare serves them at `/privacy` and `/delete-account`), icons, `.well-known/assetlinks.json` (both packages: old `app.spiewnik.twa` with the upload and old Play keys; new `uk.newbroman.spiewnik` with the upload key and Play's app-signing key `72:8B:22…E8:45`).
- `android/`: `gen.mjs` (generates the TWA project) and `twa-manifest.json` (its output for 1.2.0, signing details removed). The full generated Gradle project for 1.2.0 is also on the L14 as `~/projects/Spiewnik/android-newbroman/twa-project-uk.newbroman.spiewnik.tgz`.
- `wrangler.toml`: the Cloudflare Pages config (`nodejs_compat`, compatibility date 2026-11-01). `vercel.json`: the redirect.

## Records
- In this repo, `hq/`: this file, `HQ.md` (register, decisions, waiting list), and `project-docs/` with copies of the two claude.ai project docs (`play-store-listing.md`, `monetization-plan.md`), each marked with what is out of date.
- claude.ai project "Spiewnik" (the coordinator cannot open it): the originals of those two docs, and project memory.
- The old chat's dashboard page "Śpiewnik HQ", https://claude.ai/code/artifact/34b2d574-3f56-4f78-ad9d-fcaaa818e498 : last updated 24 Nov, about the old app and Vercel. Out of date; treat `hq/` as current.
- Listing graphics (icon, feature graphic, 3 screenshots, downloaded from the old listing): `~/projects/Spiewnik/android-newbroman/listing/` on the L14.

## Running costs (worked out 10 Dec for pricing; prices from the providers' pages that day)
- Cloudflare Workers/Pages: free plan, 100,000 API requests a day, 10 ms CPU per request; Workers Paid $5/month lifts the CPU limit (recommended before charging; not taken yet).
- Supabase free: 50,000 monthly users, 500 MB database; Pro $25/month.
- DeepL API Free (Martin's shared key is a free-plan key): 500,000 characters a month shared by all users; DeepL Pro €5.49/month + €25 per million characters. Google Translate fallback: 500,000 free a month, then $20 per million.
- OpenAI (gpt-4o-mini, Whisper): about 0.5p per song added. YouTube Data API: free but search capped at 100 a day for the whole app. Spotify, iTunes, Deezer, lyrics.ovh: free.
- Per song added: about 0.5p while the free allowances last, about 3.5–4p after. Google takes about 15% of a subscription (10% service fee + about 5% billing fee, UK, after VAT). Suggested to Martin: £2.99/month or £19.99/year (his decision, not taken).

## Open items
1. **New app's listing and declarations** (needed before open testing can be reviewed). Done on 10 Dec: listing text (draft), category Education, contact hollingham.apps@gmail.com and website, privacy policy `https://spiewnik-72w.pages.dev/privacy`, ads none, advertising ID no, trader status yes, not a government app, no financial features, no health features. **Still to do (4 need attention in App content):**
   - **Sign in details** (Martin types them; blocks Target audience). The old app's reviewer account is `martin.hollingham+spiewnik@gmail.com`; its password is Martin's to supply.
   - **Target audience**: 13–15, 16–17 and 18+ (as the old app).
   - **Content rating**: needs Martin's OK, since starting the questionnaire accepts IARC's terms. The old app was rated 3+ (submitted 23 Nov under martin.hollingham+spiewnik@gmail.com).
   - **Data safety**: the plan was Export to CSV on the old app and Import from CSV on the new one (Martin, since a session cannot pick files), then change the deletion links to `https://spiewnik-72w.pages.dev/delete-account`. The old app's Data safety preview (10 Dec) shows Personal info → "App functionality, Account management" and an App activity item marked "Analytics": check that against `project-docs/play-store-listing.md` before copying.
   - **Graphics**: Martin uploads from `listing/` and saves the listing.
   - Then countries, an open-testing release (version code 1 from the library), and Martin sends it for review.
2. **The subscription build** (decided 10 Dec, not started): the database rule (no 11th song without an active plan), Play products for the two tiers, Play Billing in the wrapper (version code 2), the purchase screen in the Play app only (price, period and how to cancel shown before buying; no mention of any other way to pay), server verification with the Play Developer API (needs a Google Cloud service account on the Newbroman account) and real-time developer notifications, the translation gate (Martin's key only for Plus + Translation), and the "website only inside the app" gate (with exceptions for Supabase email links: sign-up confirmation and password reset open in a browser). Price and period: Martin's. Store description must then change ("a few free translations", "No ads, no tracking"). The privacy policy and terms will need the subscription. Martin was told charging for a service that fills in copyrighted lyrics raises the stakes with rights holders and Google's IP policy (not legal advice; worth a view before charging).
3. **Search/Discover to Deezer and iTunes**, Spotify only for Premium users (decided 10 Dec, not started).
4. **Cloudflare Workers Paid ($5/month)**: recommended because the lyric finder may exceed the free 10 ms CPU per request. Not taken; the test on 10 Dec passed on the free plan.
5. **Retire the old app** once the new one is live: retitle "(old)", unpublish; tell testers to install the new app and remove the old (the old cannot update into the new). The tester message has to be rewritten for the new app and its join link.
6. **Old OpenAI key** named "Śpiewnik" (last used 29 Nov) can be revoked; Cloudflare uses the new key "Śpiewnik Cloudflare".
7. **Android developer verification**: register `uk.newbroman.spiewnik` and its keys on the Newbroman account.
8. Older ideas from the project: sound search (AudD/ACRCloud), a native-speaker check of the JA/KO/ZH interface strings, tablet screenshots.

## Untested
- The new Play app on a phone: not confirmed by Martin that it installs from the internal test and opens **without an address bar** (Google's asset-links check passes for both keys).
- Google sign-in on `spiewnik-72w.pages.dev`: redirect URLs were added, but only email/password sign-in was used in the 10 Dec test. Password-reset and confirmation emails after the Site URL change: not tried.
- The Feedback button's package detection (`playPackage()`) inside the new app.
- Cloudflare under real use: CPU limits on heavy lyric pages; only one lyric-finder run was tested.
- The Supabase "keep-warm" ping that the old HQ page says runs every 3 days: where it runs was not checked (a free project pauses after a week idle).
- Whether new users can still get a DeepL API Free key (DeepL's help page says API Free "can no longer be purchased"). (13 Dec, app lead: DeepL's developer docs still offer a free API key; a real sign-up not tried.)

## Gotchas
- **Copying a file to the L14 under a name that already exists can deliver the old copy** (the bridge's staged store served a stale file on 10 Dec, so Martin signed the old bundle twice). Use a new file name each time, then rename on the L14 and check the checksum or contents.
- Two signed wrong bundles are kept on the L14 as `OLD-vercel-address-DO-NOT-UPLOAD*.aab`; never upload them.
- In the Play Console, an uploaded bundle can end up in the library but not attached to the draft release; re-uploading then fails with "Version code 1 has already been used". Use "Add from library".
- Play's internal-testing tester list could not be saved with a new email list on 10 Dec; the "Whichway testers" list was already ticked, and the real missing step was "Preview and confirm" → "Save and publish".
- Cloudflare serves `privacy.html` at `/privacy` (308 redirect); give Play the clean URLs.
- Vercel's environment variables are marked Sensitive and cannot be revealed. To copy a key, get it from the provider. The legacy variables `TRANSLATE_PROVIDER` and `APP_PASSPHRASE` were deliberately not copied to Cloudflare; the `KV_*`/`REDIS_URL` ones are unused.
- The Vercel Hobby plan counts 12 serverless functions at most (files in `api/` not starting with `_`); there are 7. Cloudflare has no such limit, but keep `api/` and `functions/api/` in step.
- The Edit tool turns `\u` escapes into literal characters; write regexes with `new RegExp("…")` from a script, or the build can break.
- Another session once pushed to `main` in parallel: always `git fetch` and rebase; never force-push `main`.
- The old HQ dashboard page (the artifact above) shows a reviewer password in its Reference section. Don't copy it anywhere; Martin may want it removed from that page.

## Promised to Martin and not done
- The subscription build, the Deezer/iTunes switch and the Spotify-Premium-only change (items 2 and 3): I said I would restart them once Cloudflare was live; I did not.
- Target audience and (with his OK) content rating on the new app, once he had entered the sign-in details (item 1).
- Updating the project doc `play-store-listing.md` and the "Śpiewnik HQ" page for the new package and address: not done (the repo copies in `hq/` are now the working records).
