# Auto-translate setup

The **Auto-translate** button sends the Polish lyric to `/api/translate`, which
calls a translation service with a key kept on the server and returns the
translation line-for-line. You pick the provider; both have a free tier.

```
App  ─►  /api/translate (holds the key)  ─►  DeepL  or  Google
```

Pick **one** provider, get its key, and set it in your Vercel project. DeepL
gives better Polish → English; Google is the alternative you asked for.

---

## Option A — DeepL (recommended for Polish)

1. Go to **deepl.com/pro-api** and create a free **Developer** plan account
   (1,000,000 characters in total, not renewed; a song is ~1,000–2,000). It may
   ask for a card. The old **DeepL API Free** plan (500,000 characters a month)
   can no longer be bought (DeepL's plans page, read 1 Jan 2027).
2. Open your account's **Account → API keys** page and copy the
   **Authentication Key for DeepL API**. Free keys end in `:fx`.
3. In Vercel → your project → **Settings → Environment Variables**, add:
   - `TRANSLATE_PROVIDER` = `deepl`
   - `DEEPL_API_KEY` = *your key*
4. **Redeploy**. The proxy auto-detects the free vs paid host from the key.

## Option B — Google Cloud Translation

1. Go to **console.cloud.google.com** and create a project (e.g. "spiewnik").
2. Enable billing on the project (a card is required even for the free tier).
   Cloud Translation's free allowance covers personal study comfortably.
3. **APIs & Services → Library**, search **Cloud Translation API**, click
   **Enable**.
4. **APIs & Services → Credentials → Create credentials → API key**. Copy it.
   For safety, click the key and under **API restrictions** limit it to
   **Cloud Translation API**.
5. In Vercel → **Settings → Environment Variables**, add:
   - `TRANSLATE_PROVIDER` = `google`
   - `GOOGLE_TRANSLATE_API_KEY` = *your key*
6. **Redeploy**.

> You can set both keys. When DeepL fails for any reason, the server goes on to
> Google (if its key is set) and then to OpenAI (`OPENAI_API_KEY`). The client can
> ask for `provider: "google"` explicitly. To keep Google free, set its
> characters-per-day quota to 16,000 in the Google Cloud console: under the
> 500,000 free characters a month.

## Free trial and users' own keys

- Each signed-in user gets **60,000 characters a month** on the shared key
  (`TRIAL_CHARS` in `api/translate.js`), counted server-side in the Supabase
  `usage` table (migration `001`). Title/album translations don't count.
- After that, a user can add **their own free DeepL key** in Settings. The client
  sends it once to `/api/translate` (`op: "setkey"`). The server checks it with
  DeepL, stores it in `user_keys`, and from then on uses it for that user without
  counting the trial. The key is never sent back to the browser.
- One request may carry at most 8,000 characters / 400 lines. Longer songs are
  sent in chunks.

---

## Test the function directly

After deploying, a POST to `/api/translate` should return JSON:

```bash
curl -s https://<your-project>.vercel.app/api/translate \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  --data '{"lines":["Dzień dobry","Dziękuję"],"provider":"deepl"}'
# -> {"translations":["Good morning","Thank you"],"provider":"deepl",
#     "usage":{"used":19,"limit":60000,"ownKey":false}}
```

`$SUPABASE_ACCESS_TOKEN` is a signed-in user's access token (for example from
`(await supabase.auth.getSession()).data.session.access_token` in the browser
console). Without it the function answers `401`.

## Notes

- The proxy translates **line by line** and preserves blank lines, so the
  side-by-side columns stay aligned.
- Machine translation of lyrics is a rough first draft — idiom and wordplay get
  flattened. Treat the English column as a starting point and correct it; that
  editing is where the language learning happens.
- Keys live only on the server (Vercel env vars), never in the browser bundle.
- Translating full copyrighted lyrics is fine for your own private study. If
  this ever becomes a public/shared app, revisit the licensing question then.
