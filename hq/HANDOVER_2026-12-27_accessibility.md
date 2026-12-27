# Handover: design audit, contrast, names and tap areas (27 Dec 2026)

Branch `fix/audit-accessibility`, from `main` at `a6ca121`, separate from the reload fix (PR 11). Merged as PR 12 on Martin's yes, 27 Dec: live.

## What changed
- **Contrast**: `--mist-dim` `#7c8698` → `#96a0b1` (at least 4.5:1 on all three night colours), and placeholders use it. On the paper sheet, the translation (`--ink-soft` `#73707f` → `#686574`), column headings and hints (→ `#6f6557`).
- **Names**: every field in the editor, Add Song, Settings, Feedback, sign-in and the first-language screen has a name. `Toast.jsx` is a live region, so messages are read out.
- **Tap areas**: controls are at least 44px, in one block at the end of `src/styles.css`. Text buttons keep their look; only the area around them grows.
- **Found on the way**: "Fill the gap" in Practice ran past the edge on 320 and 360px phones (`.prac.cloze` now has a width). The ✕ in the library search was announced as "Cancel", now "Close".

## Checks
- `scripts/check-accessibility.cjs` (needs `npx vite preview --port 4174`): 23 screens. At 390px, before: 24 fields without a name, 72 controls too small, 194 faint texts (counted per screen). After: none, also at 320 and 360px in English, 320px in Polish and German, 412px in Ukrainian.
- `npm test` passes.
- Not checked: a real phone, a screen reader, landscape, and the screens the script does not open (player with a video, word pop-up, auto-scroll pill, review and vocabulary with entries, Discover, list import, print, new password).

## Gotchas
- New small controls need adding to the 44px block; the script finds the ones on the screens it opens.
- `.sresult.have` (a song already in the library, in a shared list) and disabled buttons are still dimmed on purpose.
