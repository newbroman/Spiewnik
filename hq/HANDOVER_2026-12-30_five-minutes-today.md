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
