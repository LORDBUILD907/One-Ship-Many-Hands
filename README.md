# One Ship, Many Hands

Static site: serve this folder (GitHub Pages: push it and enable Pages on the branch root).

- `index.html`  landing (host / join)
- `host.html`   shared screen   (add `?debug` for bots and debug buttons)
- `play.html`   phones          (`?room=ABCD` is what the QR encodes)
- `net.js`      ALL networking (PeerJS). Interface documented at the top of the file.
- `i18n.js`     ALL text, English + Spanish
- `config.js`   constants; game tuning is in the `GAME` block
- `game.js`     authoritative simulation (no DOM)      - `roles.js` who holds which station
- `render.js`   host canvas drawing                    - `lobby.js` seats, names, colors

Tests (no dependencies): `node test-lobby.js` and `node test-game.js`.
Local run: `python3 -m http.server 8000`, then open http://localhost:8000/host.html?debug

## Stage 3 notes
- 8 waves of 30 s; after each wave a 3 s "swap stations" break (phones show the next station's tip, up to 6.5 s).
- Stations by crew size: 2-4 players = Steering, Shields, Cannon, Engine; 5 adds Repair; 6 adds Radar.
  With fewer than 4 players some people hold two stations (split screen).
- Debug (`host.html?debug`): "Bots play" cycles SLOPPY / GOOD / OFF, "Skip wave", "Wave 8", "Hull -20", "Win now".
  Test alone: add bots, start, and play one phone tab (`Open a phone tab`).

## Theme
The ship is a pirate ship by default (sea, islands, reefs, cannonballs). The original rocket is a hidden easter egg:
tap the title on the host screen five times (or open `host.html?theme=rocket`). Phones follow the host's theme.

## Stage 4 notes: boss, events, Secret Agendas
- **Boss:** wave 8 is a boss wave (a Kraken; a Mothership in the rocket theme). No timer: its health bar replaces the clock. It sways, fires bolt spreads and throws big rocks, and gets angrier under 50%. Kill it to win. Health is `BOSS_HP_BASE + BOSS_HP_PER * players` (the cannon is one station whatever the crew size, so it barely scales).
- **Events** (`events.js`, at most one per wave, never on wave 1 or the boss wave, never the same kind twice running): *Swap* (one player's Helm/Shields/Cannon is mirrored), *Cat* (a cat covers half of a phone, tap it 6 times), *Power cut* (shields down, no pumping, TV goes dark), *Fake HQ order* (e.g. "Hold your fire!": obeying costs nothing but the crew gets teased; resisting gives +50).
- **Secret Agendas** (`agendas.js`): pick the mode in the lobby on the TV. Everybody gets a private goal (tap the 🎯 on the phone to re-read it). Goals are credited to whoever holds the station at that moment, so the rotation matters. If the ship survives there is a 30 s guessing round (+50 per correctly guessed goal), then the ranking is shown. If the ship sinks nobody wins and the goals are revealed.
- **Debug:** the panel has `swap / cat / cut / hq` buttons to trigger an event now; `Wave 8` jumps to the boss.
- Tests: `node test-game.js` (33 checks, includes boss, power cut, events, agendas and the balance sim), `node test-lobby.js`.

## Stage 5 notes
- New sounds for the boss (roar, hit, death fanfare) and events (power down/up, meow, swap, HQ ping, guess tick), all synthesized.
- The Lookout now sits on the yard-arm with a spyglass when someone holds the Radar; the cannon has a flared muzzle with a dark bore so it no longer reads as a mast.
- Spanish pass on narrow phones (340 px): result title now fits.

## Folder layout
All scripts live in `js/`. The three pages (`index.html`, `host.html`, `play.html`), `style.css` and `fonts/` stay at the repo root. The `test-*.js` files also stay at the root and load `./js/...`.
