# Śpiewnik: source repo

Śpiewnik is run by the **Hollingham Apps coordinator** (from 12 Dec 2026): https://claude.ai/code/session_0121bgnF35cFNyj9ZFQ27Qea
Its records for all of Martin's Play apps are in the private repo `newbroman/hollingham-apps-hq`. A change to Śpiewnik's versions, tracks or waiting list goes on that board as well as in `hq/HQ.md`.

## At the start of every session
1. Read `hq/HQ.md` and `hq/TAKEOVER.md`, then the newest `hq/HANDOVER_*.md` if there is one.
2. Register the session in the register in `hq/HQ.md`.

## While working
- Design, scientific, legal and money decisions are Martin's: ask him.
- A push to `main` deploys the live site (Cloudflare Pages) within a minute: only with Martin's go-ahead for user-visible changes. Nothing to Google Play without his go-ahead.
- Keep passwords, keys and signing details out of the repo, the docs and chat.
- Every API endpoint lives in `api/` and has a one-line wrapper in `functions/api/`.

## At the end
- Update your row in `hq/HQ.md`; if you changed code, add `hq/HANDOVER_<date>.md` (commits, what changed, gotchas).
