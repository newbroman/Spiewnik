"""Promote the release on one Play track to another, without uploading anything.

Used by .github/workflows/release.yml (copied from Music of the Spheres). Play refuses a version code it already
has, so a build already on Internal testing reaches Open testing or Production by being promoted, not uploaded again.

The source release may be completed or draft (before the app's first review Play only holds drafts).
The new release gets the status asked for: "completed" (the default) or "draft" (needed until Google has
reviewed the app's first release).

Reads the service-account key from PLAY_KEY. Usage: play_promote.py <package> <from-track> <to-track> [completed|draft]
"""
import json, os, pathlib, sys
from google.oauth2 import service_account
from google.auth.transport.requests import AuthorizedSession

pkg, src, dst = sys.argv[1:4]
status = sys.argv[4] if len(sys.argv) > 4 else "completed"
if status not in ("completed", "draft"):
    print(f"::error::status must be completed or draft, not {status}")
    sys.exit(1)
creds = service_account.Credentials.from_service_account_info(
    json.loads(os.environ["PLAY_KEY"]), scopes=["https://www.googleapis.com/auth/androidpublisher"])
s = AuthorizedSession(creds)
base = f"https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{pkg}/edits"

def ok(r):
    if r.status_code >= 300:
        print(f"::error::Play answered {r.status_code}: {r.text[:500]}")
        sys.exit(1)
    return r.json()

edit = ok(s.post(base, json={}))["id"]
releases = ok(s.get(f"{base}/{edit}/tracks/{src}")).get("releases", [])
rel = [r for r in releases if r.get("status") == "completed"] or [r for r in releases if r.get("status") == "draft"]
if not rel:
    print(f"::error::no completed or draft release on {src}")
    sys.exit(1)
r = max(rel, key=lambda r: max(int(c) for c in r["versionCodes"]))
new = {k: r[k] for k in ("name", "versionCodes", "releaseNotes") if k in r}
new["status"] = status
notes = [{"language": f.name.removeprefix("whatsnew-"), "text": f.read_text().strip()} for f in sorted(pathlib.Path("store/whatsnew").glob("whatsnew-*"))]
if notes:
    new["releaseNotes"] = notes  # the notes as they stand now, which may be newer than the build's
ok(s.put(f"{base}/{edit}/tracks/{dst}", json={"track": dst, "releases": [new]}))
ok(s.post(f"{base}/{edit}:commit"))
msg = f"Promoted {r.get('name', '')} (codes {', '.join(r['versionCodes'])}) from {src} to {dst} as {status}"
print(msg)
with open(os.environ.get("GITHUB_STEP_SUMMARY", os.devnull), "a") as f:
    f.write(msg + "\n")
