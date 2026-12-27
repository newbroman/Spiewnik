# Śpiewnik: source repo

Śpiewnik is run by the thread "Lead Śpiewnik" in Martin's Claude project (from 27 Dec 2026): https://claude.ai/code/project/chan_01U9hkahu2oTTscT8CAhg2aQ
This repo is public: nothing private goes in it.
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
