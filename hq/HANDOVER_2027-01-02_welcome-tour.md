# Handover: welcome tour (2 Jan 2027)

Martin, 2 Jan: "I'd say probably all the apps need a welcome tour". Website only; no Play version.

- **What it is.** Six short cards beside the real controls, a ring round each: sample song, tap a line, Practice, Five minutes today, add a song, Help. Nothing is darkened or locked. Steps and placing: `src/lib/tour.js`; drawing: `src/views/Tour.jsx`. It replaces the three text slides (`TourOverlay.jsx`).
- **When.** By itself once, only for an account with no songs (`spiewnik-tour-v1` in localStorage), never from a shared link. Anyone: Settings, Help, "Show me around".
- **Back.** The phone's Back and Escape end the tour and leave the screen. The app's own back arrows do not end it: `byUs` in `App.jsx` marks those.
- **Gotcha.** Going back, the browser restores the old scroll place a little late, so a step brings its control into sight for its first 0.7 s, not once.
- **Sample song.** It had a translation only for English readers, so for everyone else a tapped line showed nothing and "Five minutes today" was empty. `demoSong.js` now has the first verse and refrain in 18 more languages (our own literal wording, no native check). Polish readers get the English. Samples added earlier are unchanged.
- Checks: `scripts/test-tour.mjs` (in `npm test`), `scripts/check-tour.cjs` (WIDTH, HEIGHT, UI, ZOOM, ONLY). Not tried on a real phone or with TalkBack.

## Later on 2 Jan: the setup

Martin: "Śpiewnik Tour should go through the setup". After the first five steps the tour now opens Settings: language, DeepL key, OpenAI key, YouTube key, Spotify app, then Help there. Twelve steps, so longer than the shared pattern's six, for this reason. The Practice step says to allow the microphone.

- Settings steps end when the person leaves Settings; Done leaves them there. Steps point at `.setlang` and `.key-<service> .keyfields` in `Settings.jsx`.
- Outside English and Polish, many texts on the Settings page itself are still English.
