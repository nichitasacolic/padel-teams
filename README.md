# Padel Teams

A small web app for a padel session with friends. Everyone puts in their name, the app makes the teams for 8 players on 2 courts, and you keep the score round by round.

**Live:** https://padelvineri.github.io/ (GitHub Pages, published from `main`; a push updates it within about a minute)

## What it does now

- Type your name and tap **Add me**: it appears on the list with the time you signed in.
- The same name can't be added twice (case and accents are ignored).
- Remove a name with the × next to it. **Undo** brings it back.
- **Clear list** empties it, also with undo.
- With exactly 8 names, pick a format and tap **Make teams**. The draw is random.
- Each round shows court 1 and court 2. Enter one team's points (type them or use − / +); the other team gets the rest.
- The standings update after every score. Tap a round number to check or fix an earlier round.
- **End game** or **New game** goes back to the list, with undo.

## Formats

**Americano + finals** (9 rounds, about 2 hours)
- Rounds 1–7, to 16 points: everyone partners each other player once and faces each other player twice. Nobody sits out.
- Rounds 8–9, finals to 20 points: after round 7 the top 4 play on court 1 for places 1–4, the bottom 4 on court 2 for places 5–8. Final 1 is 1+4 vs 2+3; final 2 pairs by the new standings and never repeats a team.
- Final places: court 1 players take 1–4, court 2 players 5–8, each group ordered by all their points.

**Americano** (7 rounds to 24 points): the same 7 rounds, no finals; most points wins.

Standings: most points, then most wins.

## Where the list and the game are kept

In the browser that opened the page (`localStorage`), so a reload keeps everything. There is no server, no account and no tracking. The list is per device, so for now one phone gets passed around. Signing in from everyone's own phone needs a small shared database; that's a later step.

The fonts (Inter, Space Grotesk, JetBrains Mono) load from Google Fonts. Without a connection the page falls back to system fonts.

## Run it

Open `index.html` in a browser. Nothing to install, no build step.

## Tests

```
npm test
```

Needs Node 18 or newer. No dependencies.

## Files

| File | What it is |
|---|---|
| `index.html` | the page |
| `styles.css` | the look: light grey studio, hairline grid, grotesk headings, mono labels, orange accent; dark mode follows the system |
| `app.js` | what happens when you add or remove a name |
| `list.js` | the list rules (clean names, no duplicates, limit of 64), shared with the tests |
| `game.js` | the game screens: make teams, scores, standings, results |
| `session.js` | the game rules (schedule, scores, finals, places), shared with the tests |
| `tests/` | tests for `list.js` and `session.js` |
| `icons/icon.svg` | tab icon |
