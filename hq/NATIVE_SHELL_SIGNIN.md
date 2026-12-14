# Task 23, option 2: a Kotlin shell for Śpiewnik. How sign-in would work (report, 14 Dec 2026)

This is a report for Martin to decide on. Nothing has been built.

**Shell:** a small Kotlin app on the Music of the Spheres pattern.
- It has its own WebView that loads https://spiewnik-72w.pages.dev.
- It uses Google's Play Billing Library natively.
- It keeps the package `uk.newbroman.spiewnik` and the upload key, so it installs as an update over the 1.3.x wrapper.
- It never depends on the phone's default browser.

## Sign-in today
1. **Email and password** (Supabase).
2. **Continue with Google** (Supabase OAuth: a redirect to accounts.google.com and back to the site).
3. **Email links:** sign-up confirmation and password reset (Supabase emails, which come back to the site).

## In the Kotlin shell
| Method | What happens | Change needed |
|---|---|---|
| Email and password | Works as now inside the WebView. | None. |
| Google | Google refuses its sign-in page inside an embedded WebView (error `disallowed_useragent`). | **Native Sign in with Google** (Android Credential Manager): the shell shows Google's account sheet and hands the ID token to the page, which calls `supabase.auth.signInWithIdToken`. Fallback: a Custom Tab. |
| Email links | A tap in Gmail opens the default browser (e.g. Firefox), not the app, so the session would land in the browser. | **Android App Links:** the shell claims links to the site domain (`assetlinks.json` already lists `uk.newbroman.spiewnik`), so those links open in the app and the page finishes sign-in or reset there. |

### Native Google sign-in, step by step
1. The page sees the shell's bridge (`window.SpiewnikApp`) and its Google button calls `SpiewnikApp.googleSignIn(nonceHash)` instead of redirecting.
2. The shell runs Credential Manager (`GetSignInWithGoogleOption` with the **Web** client ID that Supabase already uses, and the hashed nonce), then returns the Google ID token to the page.
3. The page calls `supabase.auth.signInWithIdToken({ provider: "google", token, nonce })`. Supabase checks the token and signs the user in to the same account as before: it's the same Google identity and the same email.
4. If there's no Google account on the phone, or Credential Manager fails, the shell opens the usual Google OAuth in a **Custom Tab**. That comes back through an App Link (`/auth/callback`) into the WebView.

**One-off setup (coordinator / Martin, Google Cloud and Supabase):**
- Create an **Android** OAuth client for `uk.newbroman.spiewnik` with the SHA-1 of the Play app-signing key and the upload key.
- In Supabase, under Google provider, Authorized Client IDs, add the client IDs.
- Add `https://spiewnik-72w.pages.dev/auth/callback` to Supabase's redirect URLs.
- There are no secrets in the app: an ID token is a one-time proof, not a key.

## What else changes
- **Accounts carry over, but the app's storage starts fresh.** The WebView has its own storage, not Chrome's, so after the update everyone signs in **once more**. The library and progress are in Supabase and come back. Device-only things start fresh: the offline copy, reader settings and the supporter flag. The supporter flag comes back from Play.
- **Website gate (stage E).**
  - The page will recognise the shell by its bridge, or by a `SpiewnikApp/<code>` tag the shell adds to its user agent. The android-app referrer goes away.
  - The "seen the app on this phone" flag can no longer pass to the browser.
  - That doesn't matter, because email links now open the app. A plain browser still shows "Get it on Google Play".
- **`/api/supporter`: no server change.**
  - The Billing Library gives the same purchase token. The page sends it to `/api/supporter`, which verifies and acknowledges it as now.
  - On the page, `billing.js` gets a second route: the bridge (product details, buy, list owned) instead of the Digital Goods API.
  - The purchase is still never consumed, so it stays once per person.
- **Billing status line and versions:** the shell reports its own version code and Billing Library state, so the Settings card tells the full story.
- **Features the shell must handle itself:**
  - the microphone (voice search, pronunciation practice);
  - Print: `window.print()` does nothing in a WebView, so it goes to Android's print service;
  - the Android share sheet, both "share to Śpiewnik" and sharing a list;
  - full-screen YouTube;
  - links to other sites (key sign-up pages, Play), which should open in a Custom Tab, not inside the app;
  - the back button.
- **Store listing / Data safety:** no new data. Sign-in through Google's account sheet is the same Google sign-in as now.

## Order of work, if Martin goes ahead
1. Web side: bridge detection, the native Google route, the `/auth/callback` page and the bridge route in `billing.js`. This is safe to release first: the browser and the TWA keep working as now.
2. The Kotlin shell: WebView, App Links, Credential Manager, Billing Library and the features above. Version code 3 (or 4 if option 1 ships first).
3. Google Cloud and Supabase setup (above), then an internal test with Firefox as the default browser.
