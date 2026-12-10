# When the Mountain Calls: The ASCII Roguelike

![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)
![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/ASEP9929/makefun-when-the-mountain-calls-01/rank.svg)
![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/ASEP9929/makefun-when-the-mountain-calls-01/reward.svg)

An original ASCII roguelike for the [When the Mountain Calls bounty](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890): one adventurer `@`, a seeded mountain pass of nine connected regions, and a single quest per seed — recover a relic, break a curse, or drive out a beast.

## How it plays

- **Nine regions, one seed.** Every seed builds a different 3×3 pass of connected regions (`?seed=N` in the URL picks one). The seed, region (n of 9), quest, clue and gear are always on screen.
- **One quest, one true clue.** An inscription names the true region of the quest target. A hermit and a torn map each name somewhere else — the clue matters because the leads lie.
- **Gear gates danger.** A torch for the dark hollow, a rope for the chasm, a ward charm for cursed ground, sturdy boots for the rubble. Without the right gear the danger hurts or blocks you; with it you pass. Your pack holds six items, so every pickup is a choice.
- **Ordinary encounters, real tactics.** Swarming bats flee torchlight; wolves hunt in packs when they see you; a stone guardian never leaves its chokepoint door. Fight where you stand, throw a stone to lure them away, wait them out, spend a scarce potion — or retreat.
- **The way back changes.** Finish the quest and the mountain wakes: rockfall seals old doors, a shortcut tears open, the light dims, and woken horrors rise. Get home to the Trailhead alive.
- **Death ends the run.** The end screen reports the cause, turns taken, regions visited and quest status. Victory does the same.

## Controls

Arrows / WASD / hjkl to move (bump to attack) · `.` wait · `g` pick up / act · `t` throw a stone, then a direction · `u` drink a potion · `i` inventory · `?` help · `r` new mountain.

## Screenshot scenes

`?shot=start|play|return|end` renders fixed scenes for the entry's screenshots: the title and quest intro, an ordinary encounter mid-fight with its tactical choice, the changed pass on the way back, and the run's end.

## Layout

- `game/index.html` — the page, nothing but a canvas and one module script.
- `game/src/random.js` — the seeded PRNG.
- `game/src/world.js` — the nine-region pass, hazards, gear and inhabitants.
- `game/src/quest.js` — the quest, clues, false leads, and the mountain waking.
- `game/src/enemies.js` — enemy behaviour and combat.
- `game/src/render.js` — all canvas drawing: map, HUD, panels, screens.
- `game/src/input.js` — keyboard turns.
- `game/src/main.js` — state, the turn loop, actions, screenshot scenes.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun game library.
- `vendor/makefun-game.ts` — make.fun's game library, unchanged.

## Credits

Original ASCII art by ASEP9929 — no external assets, no network. Pure ASCII, standard library only.
