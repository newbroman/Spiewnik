"""Upload the store listing in store/listing.json to Google Play, all languages in one edit.

Used by .github/workflows/listing.yml (Actions > Store listing > Run workflow). listing.json holds, per Play
locale (en-US, de-DE, ...), "title" (at most 30 characters), "short" (80) and "full" (4000). The lengths are
checked before anything is sent. One edit: insert, one listings.update per language, commit. If anything fails
before the commit, nothing is published, so a failed run can simply be run again.

An existing promo video link on a listing is carried over (an update without it would remove it).

A language Play does not offer for listings is dropped and named in the log; any other refusal stops the run.
If Play will not send the changes for review automatically, the commit is retried with the
changesNotSentForReview value Play asks for (the changes then wait in the Console's Publishing overview).

Reads the service-account key from PLAY_KEY. Usage: play_listing.py [package] [listing.json]
"""
import json, os, sys

PKG = sys.argv[1] if len(sys.argv) > 1 else "uk.newbroman.spiewnik"
PATH = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "..", "store", "listing.json")
LIMITS = {"title": 30, "short": 80, "full": 4000}


def summary(line):
    print(line)
    with open(os.environ.get("GITHUB_STEP_SUMMARY", os.devnull), "a") as f:
        f.write(line + "\n")


listing = json.load(open(PATH, encoding="utf-8"))
errors = []
for lang, texts in listing.items():
    for field, limit in LIMITS.items():
        text = texts.get(field, "")
        if not text.strip():
            errors.append(f"{lang}: {field} is empty")
        elif len(text) > limit:
            errors.append(f"{lang}: {field} is {len(text)} characters (at most {limit})")
if errors:
    for e in errors:
        print(f"::error::{e}")
    sys.exit(1)
print(f"Lengths checked: {len(listing)} languages")
if "--check" in sys.argv:
    sys.exit(0)

from google.oauth2 import service_account
from google.auth.transport.requests import AuthorizedSession

creds = service_account.Credentials.from_service_account_info(
    json.loads(os.environ["PLAY_KEY"]), scopes=["https://www.googleapis.com/auth/androidpublisher"])
s = AuthorizedSession(creds)
base = f"https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{PKG}/edits"


def fail(r, what):
    print(f"::error::{what}: Play answered {r.status_code}: {r.text[:800]}")
    print("Nothing was committed, so nothing has changed on Google Play.")
    sys.exit(1)


r = s.post(base, json={})
if r.status_code >= 300:
    fail(r, "edits.insert")
edit = r.json()["id"]

done, dropped = [], []
for lang, t in listing.items():
    body = {"language": lang, "title": t["title"], "shortDescription": t["short"], "fullDescription": t["full"]}
    old = s.get(f"{base}/{edit}/listings/{lang}")
    if old.status_code == 200 and old.json().get("video"):
        body["video"] = old.json()["video"]
    r = s.put(f"{base}/{edit}/listings/{lang}", json=body)
    if r.status_code >= 300:
        msg = r.text.lower()
        if r.status_code == 400 and lang != "en-US" and ("language" in msg or "locale" in msg):
            print(f"::warning::{lang} dropped: Play answered {r.status_code}: {r.text[:300]}")
            dropped.append(lang)
            continue
        fail(r, f"listings.update {lang}")
    print(f"Uploaded {lang}: {t['title']}")
    done.append(lang)

r = s.post(f"{base}/{edit}:commit")
review_note = "sent for review automatically"
if r.status_code >= 300 and "changesnotsentforreview" in r.text.lower():
    want = "true" if "true" in r.text.lower() else "false"
    print(f"Commit answered {r.status_code}: {r.text[:500]}")
    print(f"Retrying the commit with changesNotSentForReview={want}")
    r = s.post(f"{base}/{edit}:commit", params={"changesNotSentForReview": want})
    review_note = (f"committed with changesNotSentForReview={want}"
                   + ("; send the changes for review in the Play Console (Publishing overview)" if want == "true" else ""))
if r.status_code >= 300:
    fail(r, "edits.commit")

summary(f"Store listing committed for {len(done)} languages: {', '.join(done)}")
summary(f"Review: {review_note}")
if dropped:
    summary(f"Dropped (not offered by Play): {', '.join(dropped)}")
