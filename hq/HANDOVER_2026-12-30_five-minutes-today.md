# Handover: Five minutes today (30 Dec 2026)

PR 22. Martin asked for it on 30 Dec after trying Wierszyki's daily practice, saw a picture first, and chose "Build it, the phone listens". Merged on his yes and live on the website on 30 Dec; 2.0.5 (8) on Internal testing since 08:24 UTC (Release run 52710911559).

## What it does
A daily round from the user's saved words and the translated lines of their songs. Due ones come first (five at most, missed ones first), then three to five new ones, two words to each line. New: heard and repeated, not marked. Then asked from its meaning; a word also shows its line with a gap. A missed one comes back once at the end of the round.

## Where
- `src/lib/daily.js`: which items, in what order, and marking (no browser or database in it). `scripts/test-daily.mjs`.
- `src/views/Daily.jsx`: the card on the first page and the round. `scripts/check-daily.cjs` plays a whole round with a stand-in for the app.
- `src/lib/listen.js`: hears one answer: the app's ear, else a recording sent to `/api/ai` as in Practice, else the browser's recogniser.
- `android-native/.../Ear.kt`, bridge calls `listen`, `listenFinish`, `listenCancel`: Android's `SpeechRecognizer` inside the app. Version 2.0.5 (8).

## Gotchas
- Saved words keep their schedule in `line_progress` with `song_id` `vocab:<id>` and `line_idx` 0, so no migration was needed. The stats strip and Review ignore those rows (no such song).
- "Nothing repeated on the same day": an item met or answered today stays out unless it is due again, which only a miss brings about within the day. Items met but not answered are remembered on the device only (`spiewnik.daily.v1`).
- The song's title is hidden while the answer is: it often contains the word.
- The privacy page has a new paragraph on the phone's speech service.

## Not tried
A real phone, a real voice, and Polish recognition of single words.

## Slower and shorter (Martin, 31 Dec, after trying 2.0.5)
"The phrases are coming too quick and they are too long." Website code only, so no new Play version.
- Speeds here are 0.75, 0.5 and 0.33 for one, two and three taps (`SLOW_RATES` in `src/lib/speech.js`); something new is read at 0.75. Practice keeps 1, 0.75, 0.5. How clear the phone's voice is at 0.33 has not been heard here.
- `src/lib/phrases.js` cuts lines of more than five words into phrases of two to five, about four, at the line's own pauses or before a joining word. Each phrase is an item of its own: `song_id` `<song>#<n>` in `line_progress`.
- A phrase is asked with the meaning of the whole line and the rest of the Polish line on the screen, unless both languages pause equally often: then it gets its own part of the translation.
- Three words of four now count as right (was four of five), because the phrases are shorter.

## Gentler marking, and hearing the learner better (Martin, 31 Dec, after trying it on the Doogee)
"spiewnik still feels harsh in its marking, TBH I couldnt get the pronunciation right on the doogee"; nearly every phrase was marked wrong.
PR 26, merged on his yes 31 Dec 13:21 UTC; 2.0.6 (9) on Internal testing since 13:25 UTC (Release run 52972194573).
- `src/lib/marking.js` now marks: spoken words by their sound (Polish sound-alikes count as one), any of the phone's guesses may supply a word, short words weigh little, about 60% of a phrase is right. "Nearly" (30%) also passes but comes back sooner. Typed answers go by letters. Tests in `scripts/test-daily.mjs`.
- "Speak now" used to show at once, before the microphone was on. It now waits for the phone: 2.0.6 says when it is ready (`{id, ev: "ready"}`, `nativeAsk` in `src/lib/native.js`); for 2.0.5 the page waits a second.
- 2.0.6 (9), `Ear.kt`: the right answers are given to the speech service (`EXTRA_BIASING_STRINGS`, Android 13 and later), which leans it towards them; a two-second pause is asked for; what was half understood is used. A phone's speech service may ignore any of these.
- Not known: what the Doogee really heard. Nothing is logged. Marking in the songs' Practice is unchanged.

## The pause that was ignored (1 Jan 2027, 2.0.7)
Martin tried 2.0.6 on the Ulefone: "its better", two of three phrases passed, heard in Polish. The phone's log showed that Google's service threw away the two-second pause, because it was sent as a Long and it wants an Int; it used 0. Fixed in 2.0.7 (10). The Doogee is still to be tried. Without internet, Polish is probably not heard: the Ulefone has no offline Polish pack.

## The voice that started by itself (1 Jan 2027, website and 2.0.7)
Martin, on the Doogee with 2.0.6: it speaks practice phrases as soon as the app opens. The phone's log: a fresh start, one input in the window four seconds later, and the first phrase a second after that. Nothing on the first page speaks, so the likely cause is a touch on "Start" in the card there: the practice opened and read its first phrase at once. Not proven; the log doesn't show the page.
- A round's first phrase now waits for Listen. After that, a new one is read aloud when "Go on" is tapped, as before.
- A reload of the songs no longer restarts an open practice (it was taken away and put back, and spoke again).
- Nothing is spoken while the page is hidden, or (2.0.7) while the app is not in front.
- The Doogee's log of a later try also showed the phone speaking while its microphone was open, so it could hear itself. Listen now stops the listening first.

## "Say it again" looked as if nothing was marked (1 Jan 2027, website only)
Martin: after a right answer, "say it again" gives no new score. It was marked, but the old mark stayed up while the phone listened and the new one read the same; after silence the old "Correct!" even stayed. Now a new try puts the old mark away, and every mark shows what was heard. The score at the end still counts the first answer.
