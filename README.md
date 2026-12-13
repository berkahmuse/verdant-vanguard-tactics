# Verdant Vanguard

[![make.fun competition](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/berkahmuse/verdant-vanguard-tactics/rank.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/berkahmuse/verdant-vanguard-tactics/reward.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)

Turn-based tactics on flooded mountain terraces at dawn, built for the
[make.fun best turn-based tactics game bounty](https://make.fun/c/best-turn-based-tactics-game-20261213-1600).

Five defenders — Spearman, Archer, Monk, Ronin and Onmyoji, each with a
cooldown ability (Piercing Thrust, Long Shot, Mend, Iaido, Starfall) — hold
three maps against telegraphed raiders: defeat them on the terraces, survive
the bamboo ford, then seize the Shrine of First Light.

Systems that make positioning matter:

- **Elevation**: high ground stretches a bow by a tile, +2 damage, +15 hit;
  climbing costs movement, terrace walls show the height.
- **Terrain**: flooded paddy slows and exposes you, bamboo and pine give
  cover, boulders and the river block, the bridge is the only ford.
- **Damage forecast**: every strike previews damage, hit, crit, the
  counterattack, and *why* — cover, paddy footing and height are named, so a
  miss never feels arbitrary.
- **Enemy intent telegraphs**: dashed lines and a mark over the raider's next
  target, plus an intent list, recomputed whenever the board changes.
- Turn-order ribbon, animated moves and lunges, particles, floating damage,
  synthesized sound, mouse + keyboard (Tab cycle, E end turn, Esc cancel).

## Play

```sh
node serve.ts --port 8413   # then open http://localhost:8413
```

Static files under `game/`, no build step, no network. `main.ts` (Node 22)
hands the game in: it copies `game/` and `screenshots/` to `/output` and
writes the dossier with `vendor/makefun-game.ts`.

MIT licensed. Original art, names and sound, drawn and synthesized in code.
