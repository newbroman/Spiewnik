# Handover: translation that keeps going, and OpenAI's new models (1 Jan 2027)

PRs 28 and 29. Website and server only; no Play version.

- **Fallbacks.** Martin, 1 Jan: "Let's keep dpel for the moment, but at the moment let's build in the fallbacks to Google and OpenAI for when dpel fails." `api/translate.js` tries DeepL, then Google (only if `GOOGLE_TRANSLATE_API_KEY` is set), then OpenAI, whatever the reason DeepL failed, for the shared key and for a user's own key. The editor says which service did it.
- **Cost.** Fallbacks on the shared keys count toward the same free allowance (15,000 characters a month for lyrics, 20,000 for titles). A user's own OpenAI key is used when saved and counts toward its 1,000-a-month ceiling. There is no total limit over all users in the code: for Google, set a quota of 16,000 characters a day in its console, which stays inside its 500,000 free a month.
- **OpenAI models.** OpenAI switches `gpt-4o-mini` off on 14 Jan 2027 and `whisper-1` on 26 Feb 2027. `api/ai.js` now uses `gpt-6-luna` and `gpt-transcribe`, and tries the old one only if the new one is refused. Remove `OLD_CHAT_MODEL` and `OLD_HEAR_MODEL` after those dates.
- **DeepL text.** A new free key gives 1,000,000 characters in total, not 500,000 a month.
- Tests: `scripts/test-translate.mjs`. **Not tried against the real services**: the new models, and translation by OpenAI.
