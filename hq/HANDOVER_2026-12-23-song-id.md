# Handover 23 Dec 2026: "Identify a song" (branch `feature/song-id`, not live)

Martin, 23 Dec: identify a song playing nearby with the AudD API (https://docs.audd.io), only on the
user's own AudD token, or 10 identifications per user per month on the shared token `AUDD_API_TOKEN` (Martin, 23 Dec; counted in `public.usage`, kind `audd_trial`, this month; fails closed). `GET /api/recognize` says whether the user has a key or tries left, so the app asks for a key before recording when nothing is left. The result goes into the Add Song search box
and the normal search runs; nothing is added until the user picks.

## What changed
- `supabase/migrations/004_audd_key.sql`: `user_keys.audd_key`; kind `audd` in `get_user_key`,
  `set_user_key` and `user_key_status` (the last so Settings can show the key is saved).
- `api/recognize.js` + `functions/api/recognize.js`: new `/api/recognize`.
- `api/keys.js` (service `audd`), `api/_ownkeys.js` (`mediaKeys({ audd: true })`).
- `src/views/AddSong.jsx`: a music-note button (10 s, tap again to stop early). Shown to everyone;
  without a key it points to Settings after recording. Recording has the browser's echo cancellation,
  noise suppression and gain control off, as they spoil music.
- `src/views/Settings.jsx`: AudD key card. `src/i18n.js`: new strings in all 20 UI languages
  (Claude's translations, not checked by native speakers).
- `scripts/test-recognize.mjs`, added to `npm test`.
- Not changed: the Help text, the tour, the privacy page, the store listing.

## Martin must do, in this order
1. Run `supabase/migrations/004_audd_key.sql` in the Supabase SQL editor (before the branch goes live;
   until then saving an AudD key fails with "Couldn't save the key"). Run 004 again if 003 is ever re-run.
2. Approve the privacy wording below (or change it) and the Play Data safety change.
3. Give the go-ahead to merge to `main` (live at once).

## Untested
- Any real AudD call: recognition, whether AudD reads the WebView's WebM/Opus or MP4 recordings,
  and its no-match and error answers (only stubs).
- The `check()` when saving a key: 900/901 = bad token is a best guess; with no audio a good token is
  expected to get another error (such as 700, "no file"), which counts as OK.
- The microphone and the button on a phone, in the Android app's WebView and in a browser.
- The migration has not been run against any database.

## Privacy policy and Play Data safety
A clip of about 10 s now goes to AudD, a third party, through the app's server. `public/privacy.html`
and the Data safety form (audio: shared / collected, optional, not stored by the app) need updating.
The clip may catch voices nearby. AudD's own retention has not been checked: read its privacy policy
before approving. The live page is NOT edited.

Draft for Martin (a list item under third parties, plus a paragraph):

> **AudD** — only if you add your own AudD key and tap "Identify a song": a recording of up to about
> 10 seconds is sent to AudD to recognise the music.
>
> **Identify a song.** When you tap "Identify a song", the app records up to 10 seconds from your
> microphone and sends the clip through our server to AudD (audd.io), using your own AudD account.
> The clip can include voices and other sounds near you. The app does not store it or your results;
> only if you pick a search result is that song added to your library. AudD handles the clip under
> its own privacy policy. If you would rather not send audio, don't use this feature.


## Later the same evening (coordinator)
- Martin approved the privacy paragraph; it is in `public/privacy.html` on this branch (goes live with the merge), worded for the trial.
- Shared allowance added (first 3 in total, then changed by Martin to 10 a month) (`api/recognize.js`, `readUsage(..., { allTime: true })` in `api/_supa.js`), with tests. Needs Martin's AudD token as the Cloudflare production secret `AUDD_API_TOKEN`; without it the trial is simply off.
- Play Data safety: declare Audio shared with a third party (AudD) for this feature.
- AudD's account is a trial until 5 Jan 2027; after that `AUDD_API_TOKEN` needs a paid plan ($5/month for 1,000) or AudD's educational scheme, or the shared allowance simply stops (the app then asks for an own key).
