# Handover: Spotify links that wouldn't open (28 Dec 2026)

Live since 28 Dec 2026: PR 15, merged on Martin's yes (`b0874f5`).

## Why
Martin shared a single (Spotify shares singles as album links) and Śpiewnik wouldn't open it. Every Spotify link needed the user's own Spotify app; without one, nothing opened. The extra parts after "?" were not the problem. Whether Martin's account has a Spotify app saved was not checked.

## What changed
- `api/_spotifylink.js` (new): links to songs, singles, albums and artists work without a Spotify app. Name from Spotify's public oEmbed, artist from the public page's description, songs from Deezer. The user's own app is still used first when there is one. If the page doesn't give the artist, the user gets the songs or albums of that name to pick from.
- Playlists still need the own app; the message now says so.
- Also accepted: `intl-xx` links, `/embed/`, `spotify:` addresses, short links (`spotify.link`, `spotify.app.link`, `spoti.fi`), and a link with other words around it.
- Two calls Spotify changed in February 2026, for users with their own app: playlists moved to `/items`, and search allows at most 10 results (we asked for 25).
- Privacy page: Spotify now also receives the address of a pasted link when the user has no Spotify app; date 28 December.

## Checks
- `scripts/test-spotify-links.mjs` (in `npm test`), all services stubbed. Sharing and pasting checked in a browser with the API stubbed.
- Read by hand on 28 Dec: Spotify's oEmbed, the page description and Deezer all give "tylko kochaj mnie", Zalia, one song, for Martin's link.
- Not checked: the server on Cloudflare reading Spotify's page (Spotify sends some callers a page without the description; the pick-from-a-list answer covers that), a real short link, a real Spotify app, a phone.
