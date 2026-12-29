# Handover: Listen in Practice was silent (29 Dec 2026)

PR 17, merged on Martin's yes on 29 Dec; the website part is live. 2.0.4 (7) is on Internal testing since 23:37 UTC (Release run 52637764813). Production waits for Martin.

## Why
Martin pressed Listen on the Doogee and heard nothing. Practice used the browser's `speechSynthesis`. Android's WebView doesn't have it, so in the Kotlin app (2.0.0 and later) the call failed, and an empty `catch` hid it. The phone's log agrees: the app never contacted the phone's speech engine. The old wrapper ran in Chrome, which has it. Practice is the only place that reads text aloud; recording and playing back your own voice work.

## What changed
- `android-native/.../Speech.kt` (new): the phone's text-to-speech, behind `speak` and `speakStop` in `AppBridge.kt`; the manifest declares `TTS_SERVICE`. It answers when the voice starts or says why it can't (`no_engine`, `no_voice`, `speech_failed`). Version 2.0.4 (7).
- `src/lib/speech.js` (new): app voice in the app, `speechSynthesis` in a browser, and always a reason when there is no sound, shown under the button. In 2.0.3 and older it says that Listen needs 2.0.4.
- `.github/workflows/android.yml`: tests, lint and an unsigned bundle on pull requests that touch the app. Needs Java 21 (Robolectric with Android 16).
- `.github/workflows/release.yml` and `tools/play_promote.py`: build, sign and publish, or promote, by hand only. Needs the secrets `UPLOAD_KEYSTORE_B64` and `UPLOAD_KEYSTORE_PASS` (set by Martin, 29 Dec) and, in the Play Console, "Release apps to testing tracks" for the `spiewnik-play@` account (granted 29 Dec).

## Not checked
Real sound on a phone; whether the Doogee has a Polish voice.
