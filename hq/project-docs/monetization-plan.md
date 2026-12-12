# Copy of the claude.ai project doc `claude/monetization-plan.md` (project "Spiewnik"), taken 12 Dec 2026

> Copied because the coordinator cannot open claude.ai projects. **Partly superseded on 10 Dec**:
> Martin then chose 10 free songs, then two subscription tiers ("Plus" = unlimited songs with
> the user's own DeepL key; "Plus + Translation" = unlimited songs on Martin's key), sold only in
> the Play app, the website not usable outside the app, the £1.99 supporter product dropped, and
> no Stripe/web payments. See "Rules" and "Open items" in `hq/TAKEOVER.md`. The Digital Goods API
> notes and the MOTS reuse below still apply.

---

# Śpiewnik — monetization plan (v1.1)

Decided 24 Nov 2026. Build this as the **next release after the current build clears review** —
don't rebuild/resubmit while v1.0.0 (versionCode 2) is still in review.

## Tiers — rule: one-time money only buys zero-recurring-cost things; anything metered sits behind the subscription that funds it.
- **Śpiewnik Plus** (subscription, ~£2.49/mo — primary): the "we run the paid services for you"
  tier. Includes everything that costs per-use:
  - **Pooled translations** — no DeepL key needed.
  - **Sound search** — audio song recognition (AudD/ACRCloud), per-lookup API cost.
  - Plus all Pro perks.
- **Śpiewnik Pro** (one-time unlock, optional / later): convenience + cosmetics only, because
  they cost nothing ongoing — unlimited library, themes, lyric export, no limits. Translations
  and sound search are NOT unlimited here (they'd be an open-ended liability for a one-off fee).
- **Free**: bring-your-own DeepL key; manual/iTunes song search; **a taste** — a few free
  translations and a few free sound-searches, then it's a Plus feature (good for conversion).

## Sound search (audio song recognition) — new in v1.1, a Plus feature
- Record ~8s via `getUserMedia`, POST to a new `/api/recognize` serverless proxy holding the key,
  forward to **AudD** (simplest, returns Spotify/Apple/lyric links) or **ACRCloud** (bigger
  catalogue, generous free dev tier), map the returned title/artist/album into the existing
  add-song → iTunes/YouTube/lyrics pipeline.
- Gate it on `plan` (free taste → Plus). Per-use cost is exactly why it belongs in Plus, not Pro.
- Needs: one more API key/secret; mic-permission + a Data Safety/privacy update (short audio
  sample sent to the provider, not stored).

## Economics (why no upfront cost forces a fee)
- Supabase: free tier is fine for a small base.
- DeepL: **free API tier = 500,000 chars/month**. A pooled DeepL *free* key covers Plus at
  £0 until collective Plus usage exceeds 500k/month — then subscription revenue funds DeepL Pro.
- AudD/ACRCloud: free dev tiers cover early use; Plus revenue funds paid tiers at scale.
- Pattern throughout: the fee pays the cost exactly when the cost appears.

## Payment routes (hybrid — Martin's call; superseded 10 Dec: Play only)
- **Browser → Stripe Checkout.** Keeps ~97%, works on web.
- **Play app → Google Play Billing** via Chrome's Digital Goods API (detect app by the
  `android-app://<package>` referrer). Google takes 15%.
- Both grant the same entitlement, stored in Supabase (single source of truth). The table
  `public.entitlements` (plan + `valid_until`, written only by the server) already exists, from
  `supabase/migrations/001_usage_and_entitlements.sql`.

## Reuse from MOTS (newbroman/music_of_the_spheres)
MOTS is a TWA already selling a one-time unlock through Play Billing + Digital Goods API, **no
server**, documented in its ANDROID.md §4. The client pattern ports directly:
- `SUP = { pkg, bill: "https://play.google.com/billing", skus: [[id, ...]] }`
- detect Play app: `document.referrer.startsWith("android-app://" + pkg)`
- `if ("getDigitalGoodsService" in window) svc = await window.getDigitalGoodsService(SUP.bill)`
- check owned: `await svc.listPurchases()`; buy: `new PaymentRequest([{ supportedMethods: SUP.bill, data: { sku } }], ...).show()` → `details.details.purchaseToken`
- MOTS consumes one-time purchases immediately (no server) and stores locally. **For Śpiewnik,
  write the entitlement to Supabase instead** so it syncs.
- Enabling Play Billing in Śpiewnik's wrapper means generating it with the `playBilling` feature
  on (`android/gen.mjs`), a new version code, re-sign and upload.

## Build phases (24 Nov plan; see TAKEOVER.md for the 10 Dec version)
1. Entitlement plumbing; `/api/translate` honours the plan; an upgrade screen.
2. Sound search (optional, later).
3. Play path: Play Billing in the wrapper; products in Play Console; Digital Goods API client;
   write the plan to Supabase.
4. (Dropped 10 Dec) Web path via Stripe.
5. Subscription correctness: server verification (Play Developer API + real-time developer
   notifications) → Supabase.

## Prerequisites (Martin)
- Google Play payments/merchant profile — **already done** (MOTS uses it).
- (For server verification) a Google Cloud service account with Play Developer API access on the
  Newbroman account.
