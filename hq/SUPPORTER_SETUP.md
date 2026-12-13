# Supporter purchase: what Martin and the coordinator set up (task 22, stage D)

Martin, 13 Dec 2026: a one-off **£1.99** "supporter" product, once per person, **enforced by Google Play**. Play refunds a one-time purchase that isn't *acknowledged* within 3 days, and a web app can't acknowledge from the page, so `/api/supporter` acknowledges each purchase with the Google Play Developer API. That needs a Google Cloud **service account** with access to the app in Play Console, and its key as a **Cloudflare secret**. The key never goes in the repo, the docs or a chat.

The code is ready (branch `claude/sharp-pascal-s3owhn`). Until the secret exists, `/api/supporter` answers `not_configured`. **Don't release stage D to users before the secret works**, or purchases would be refunded after 3 days.

## 1. Martin: service account (Google Cloud Console, signed in as the Newbroman account)
1. https://console.cloud.google.com → pick or create a project owned by the Newbroman account (for example "spiewnik-play").
2. APIs & Services → Library → **Google Play Android Developer API** → Enable.
3. IAM & Admin → Service accounts → **Create service account**: name `spiewnik-play`. It needs no Cloud roles; skip "Grant access". Done.
4. Open it → Keys → Add key → Create new key → **JSON**. The browser downloads one file. Move it on the L14 to `~/keys/spiewnik/play-service-account.json`, `chmod 600` it, and add it to KeePassXC. Don't paste its contents anywhere else.
5. Note the service account's email (`spiewnik-play@<project>.iam.gserviceaccount.com`). The email isn't secret.

## 2. Coordinator, on Martin's go: Play Console access
Play Console (Newbroman) → **Users and permissions** → Invite new users → the service account email → **App permissions** → add *Śpiewnik – Learn by Song* (`uk.newbroman.spiewnik`), with:
- View app information and download bulk reports (read-only)
- View financial data, orders and cancellation survey responses
- Manage orders and subscriptions

Then Invite user. Google says new permissions can take up to a day or more to start working.

## 3. Martin: the Cloudflare secret
Either from the L14, with nothing pasted:
```
cd ~/projects/Spiewnik && npx wrangler pages secret put GOOGLE_SERVICE_ACCOUNT_JSON --project-name spiewnik < ~/keys/spiewnik/play-service-account.json
```
(The first time, `npx wrangler login` opens the browser to sign in to Cloudflare.)
Or in the dashboard: Workers & Pages → `spiewnik` → Settings → Variables and Secrets → Add → type **Secret**, name `GOOGLE_SERVICE_ACCOUNT_JSON`, value = the whole contents of the JSON file, for **Production** (and **Preview** if testing on the branch preview).
A secret takes effect at the next deployment.

## 4. Coordinator: the product (after 1.3.0, code 2, is on internal testing)
Monetize → Products → **One-time products** (In-app products) → Create:
- Product ID **`supporter`**. The code depends on it, and Play never lets a product ID be reused.
- Name "Supporter", description e.g. "Say thank you and help keep Śpiewnik free." (Martin approves the text.)
- Price **£1.99**, with Play's converted prices for other countries. Then **Activate**.
The app shows Play's name, description and price. Nothing about the price is in the code.

## 5. Testing (licence testers on the internal track)
- Install 1.3.0 from the internal test link and open Settings. A **Support Śpiewnik** card appears, with Play's price. It shows only inside the Play app.
- Buy with a licence tester's test card. The card turns into "Thank you". Check in Play Console → Order management that the order shows as **acknowledged**.
- Reopen the app: it still says thank you. Try to buy again: Play refuses ("You already own this item").
- Not tried yet anywhere: a real purchase, the service account against the real API, Play's 3-day refund if acknowledgement fails.
