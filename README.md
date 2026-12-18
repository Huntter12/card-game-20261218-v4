# Skyforge Bastion — the lane card battler

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/c/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/Huntter12/card-game-20261218-v4/rank.svg)](https://make.fun/c/best-card-game-20261218-0000/leaderboard)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/Huntter12/card-game-20261218-v4/reward.svg)](https://make.fun/c/best-card-game-20261218-0000)

An original lane-based card battler built for the make.fun bounty
**best-card-game-20261218-0000**
([bounty page](https://make.fun/bounty/best-card-game-20261218-0000)).
Your flying fortress holds three sky-lanes against the storm fleet:
deploy unit cards into the Dawn, Zenith and Dusk lanes, draft a deck
island by island across a branching campaign map, collect rule-bending
relics from elites, and break **THE TEMPEST THRONE** — or watch the
bastion fall out of the sky.

## The campaign

- **Branching island map:** 8 columns of floating islands — ⚔ battle
  (draft 1 of 3 cards after), 💀 elite (harder squadron, drops a relic),
  🪙 sky-market (cards, a relic, repairs, card removal), 🔥 rest island
  (repair 30% or forge a ★ upgrade), ❓ story events with real
  trade-offs, and the 🌩 boss.
- **Three-lane battles:** one unit holds each lane. It attacks the front
  enemy every turn — or bombards the storm gate when its lane is clear.
  Enemies fly from the gate toward your bastion across 3 steps; an empty
  lane lets them through to strike the tower itself. Energy refills and
  your hand redraws each turn; draw/discard piles reshuffle live.
- **36 named cards** in three rarities (steel COMMON, violet RARE, gold
  LEGENDARY frames) with giant cost orbs and ATK/HP badges: 22 units and
  14 spells, ten keywords (🛡 Shield, 🗡 Pierce, 💥 Splash, 💚 Mend,
  💫 Stun, ⚡ Swift, 🌵 Thorns, 🧱 Guard, 📯 Rally, 🧨 Volatile).
- **12 relics** that bend the rules: +1 energy, +1 draw, deploy shields,
  a phoenix feather that refuses death, merchant discounts, and more.
- **10 storm-fleet enemy types** with readable intents (ADVANCES /
  STRIKES / VOLLEY / SUMMONS / MENDS / SHIELDS) and named AI, wave plans
  per island, and a boss with a telegraphed 5-turn intent cycle.
- **Three difficulties** (Story / Captain / Tempest), seeded runs shown
  on the title screen, automatic save/continue, best-score tracking,
  victory AND defeat screens with run stats.

## Controls

Mouse: click a card, then click a lane; END TURN when done. Keyboard:
`1`–`6` select a card, `A`/`S`/`D` play into the Dawn/Zenith/Dusk lane,
`Space` end turn, `P` pause, `H` help, `M` mute, `R` restart the run.

## Layout

- `game/` — the whole game as static files, no build step, no network:
  `index.html`, `styles.css`, and `src/` split by job —
  `cards-catalog.js` (36 cards, rarities, draft offers), `relics.js`
  (12 relics), `waves.js` (storm fleet, wave plans, boss intents),
  `lanes-engine.js` (three-lane combat, keywords, turn resolution),
  `campaign.js` (island map, sky-market, rest, story events),
  `render.js` (card faces, battlefield, map, screens), `audio.js`
  (WebAudio synth), `rng.js` (seeded runs), `save.js` (persistence),
  `main.js` (screens, flow, input). All art is procedural CSS/emoji;
  all sound is synthesized.
- `screenshots/` — four 1280×480 renders of the game itself: the boss
  battle cover, the title + campaign map, the victory loot screen, and
  the defeat screen.
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to
  the output directory (cleaning only its contents, never the directory
  itself) and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's vendored dossier library,
  byte-identical to the starter.

## Run it

Serve the game folder with any static server and open it in a browser,
e.g. `npx serve game` — or simply open `game/index.html`. It runs fully
offline. For the hand-in program outside the grader:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
