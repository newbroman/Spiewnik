# 27 Dec 2026: reloading with a song open reopens it

Found by the Impeccable audit. Branch `fix/reload-keeps-song`; not live until Martin's go to merge.

- Fault: `?song=<id>` was thrown away in the render where the session first arrives, because `loading` is still false there and no songs are in yet. So a reload, or a link to one song, ended in the library.
- Fix (`src/App.jsx`): keep the id until the song is in (saved copy or server), the server's list shows it doesn't exist, or the user has gone to another screen.
- A reload from the editor or Practice opens the song itself, not that screen.
- Check: `scripts/check-reload-song.cjs` (needs `vite preview --port 4174` and Playwright; the server is a stand-in). Five of its nine checks failed before the fix; all pass now. Not tried on a phone or with a real account.
