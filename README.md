# Padel Teams

A small web app for a padel session with friends. Step one: everyone puts in their name and it goes on the list. Making teams comes next.

**Live:** https://padelvineri.github.io/ (GitHub Pages, published from `main`; a push updates it within about a minute)

## What it does now

- Type your name and tap **Add me**: it appears on the list with the time you signed in.
- The same name can't be added twice (case and accents are ignored).
- Remove a name with the × next to it. **Undo** brings it back.
- **Clear list** empties it, also with undo.

## Where the list is kept

In the browser that opened the page (`localStorage`). There is no server, no account and no tracking. The list is per device, so for now one phone gets passed around. Signing in from everyone's own phone needs a small shared database; that's a later step.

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
| `tests/list.test.js` | tests for `list.js` |
| `icons/icon.svg` | tab icon |
