# Stage F draft: store listing, supporter product text, privacy policy (13 Dec 2026)

**Martin approves every word here before anything changes.** The listing and product text go into Play Console through the coordinator. The privacy policy is already edited on branch `claude/sharp-pascal-s3owhn` (`public/privacy.html`) and goes live with a push to `main`. All of it describes the app after stages B to D (live), and stage E for the "website" line.

## 1. Store listing (new app `uk.newbroman.spiewnik`)

**App name** (unchanged, 24/30): `Śpiewnik – Learn by Song`

**Short description** (76/80):
> Learn any language through songs: lyrics and translation side by side. Free.

**Full description** (about 1,900 of 4,000 characters):
> Śpiewnik turns songs into language lessons. Build your own private library of songs in any language and study each one with the original lyric and a translation lined up side by side, line for line.
>
> • Any artist, any language. Search by title or artist, browse an artist's albums, or ask for ideas by theme, then tap "Get lyrics" and the app finds and fills them in for you. Your library organises itself by language, artist and album.
> • Side-by-side study. The original and its translation sit in two aligned columns, or stacked, so you can follow the meaning line by line.
> • Immersive mode. Hide the translation and read the song in its own language, revealing a line only when you're stuck, with optional emoji anchors for each line.
> • Learn the words. Tap any word for its meaning in that line, save it to your vocabulary, and review with spaced repetition and fill-the-gap practice.
> • Pronunciation practice. Hear a line, say it back and get a per-word match score.
> • Playback. Paste a YouTube link, or add your own YouTube or Spotify key, and the player sits above the lyrics with teleprompter-style auto-scroll.
> • A localised interface in 20 languages.
>
> Free, with your own keys. Everyone gets a small free allowance of translations and smart features each month. To go further, add your own keys in Settings: a DeepL key for translation and an OpenAI key for the smart features. They run on your own accounts, with no limits from us. YouTube and Spotify keys are optional extras.
>
> Like it? You can support Śpiewnik with a one-off in-app purchase. It unlocks nothing, so everything stays free for everyone.
>
> Your library is private to your account. No ads, no tracking.
>
> Note: Śpiewnik does not include any lyrics. You add lyrics to your own private library for personal study, and automatic translations are a rough first draft to correct by hand, which is where the learning happens.

What changed from the 10 Dec text: "a few free translations… add your own free DeepL key" becomes the monthly allowance plus own DeepL **and** OpenAI keys. "Each song resolves on YouTube and Spotify" becomes playback by pasted link or the user's own keys. The supporter purchase is new. Voice search and "Slow any line down to half speed" are gone from the list, to keep it short (both features still exist; put them back if you want them). "No ads, no tracking" stays: it is still true.

Questions for Martin:
- **DeepL "free key"** (checked 13 Dec): DeepL's developer docs still offer a "Free API Key" and describe the Free plan, and no closure notice turned up (the help centre can't be read automatically). Not confirmed by a real sign-up. The listing says "a DeepL key", which is true either way; the app's buttons keep "free" (Martin, 13 Dec).
- **The website**: once stage E is live, the website only works inside the app. The listing doesn't need to say so.

## 2. Supporter product (Play Console, one-time product `supporter`)
- **Name** (max 55): `Supporter`
- **Description** (max 200): `A one-off thank-you that helps keep Śpiewnik free. It unlocks nothing: every feature stays free for everyone.`
- **Price**: £1.99 (Martin, 13 Dec), with Play's converted prices elsewhere.
The app shows this name, description and price in Settings, so whatever goes in the Console is what users see.

## 3. Privacy policy (`public/privacy.html` on the branch; dated 13 December 2026)
- "An optional translation key" becomes **"Your own service keys (optional)"**: DeepL, OpenAI, YouTube and Spotify keys; stored privately; never shown back; each sent only to its own service; used only for the user's own requests; removable in Settings.
- Services: **iTunes and Deezer** for search and browsing albums. **Spotify** only with the user's own app. **YouTube** with the user's own key, plus reading the title of a pasted link. **Google Play** for the supporter purchase.
- A new section, **"The supporter purchase"**: the app is free; the purchase is optional and one-off and unlocks nothing; Google Play handles payment details and the app never sees them; the server receives a purchase token and checks it with Google, only to confirm the purchase, and doesn't store it.
- "Deleting your data" now points to `/delete-account` as well as email, and says saved keys are deleted too.
Read it in full on the branch preview: https://claude-sharp-pascal-s3owhn.spiewnik-72w.pages.dev/privacy

## 4. Data safety (Play Console): for Martin to decide, through the coordinator
Not legal advice; these are the questions the changes raise:
- **Purchase history**: Google says data handled by Google Play's billing is Google's collection, not the developer's. The app's server does handle the purchase token briefly, without storing it. Declaring nothing new is defensible; declaring "Financial info → Purchase history: collected, not stored (ephemeral), app functionality, not shared" is the cautious choice. **Your call.**
- **Users' own keys**: no Play data type fits exactly. They are user-provided content stored for app functionality, close to the existing "Other user-generated content: collected, stored, not shared". Mentioning them there is the cautious choice.
- Location, ads ID, contacts: still none.

## Release order
1. Martin approves (or edits) sections 1 to 3.
2. Privacy policy live: a push to `main`, on Martin's go.
3. Coordinator: listing text and product text into the Console. A listing change goes through review; the coordinator times it with the other sends.
4. Data safety: Martin's answers, entered by the coordinator, with Martin ticking any declarations.
