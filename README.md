# Crumble Isle

[![make.fun entry](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01)
[![Rank](https://make.fun/badge/make-minecraft-01/Elluddd/crumble-isle-20261128/rank.svg)](https://make.fun/bounty/make-minecraft-01)
[![Reward](https://make.fun/badge/make-minecraft-01/Elluddd/crumble-isle-20261128/reward.svg)](https://make.fun/bounty/make-minecraft-01)

Crumble Isle is a first-person voxel sandbox on one small island floating in a teal dusk. The island
does not sit still: every few seconds a rim wave cracks the outer ring and the blocks hang, tremble,
and fall into the void, taking the ground out from under you.

Mine the shrinking core for **skyrock**, **moss**, **pitchstone**, **amber crystal** and **emberglass**,
then spend those blocks building outward past the breaking edge. Amber and emberglass are **anchors**:
a rim wave cracks them but never takes them, so a crystal bridge or outpost is the only ground that
outlives the wave that made it. Your score is how far from the centre you stood plus how many blocks
you placed — reach farther, build more, and keep the isle under your feet.

A run ends when you fall into the void. There is no winning screen, only a farther bridge next time.

## How to play

1. Click **Step onto the isle** (or press Enter) to start and capture the mouse.
2. Follow the **rim wave** clock at the top of the screen. The first wave arrives after ten seconds,
   then roughly every seven. A warning tone plays at two seconds.
3. Mine the beacon area and the surface for blocks. Amber spires and emberglass pockets are visible
   from the start; dig a little for the rest.
4. Before the edge reaches you, place crystal (slot 4) or emberglass (slot 5) outward to make a
   bridge that the next wave cannot eat. Skyrock, moss and pitchstone are cheap but temporary.
5. Keep moving toward the edge of the safe ground: reach is banked whenever you stand on solid
   blocks, and the score rises with it. Falling into the void ends the run; press **R** to rebuild
   the same island from the seed.

The HUD shows island integrity (how much of the original island is still standing), score and its
reach/built split, your pack size, and the next-wave countdown. A **CRACK** label means a wave is
already falling.

## Controls

| Action | Input |
| --- | --- |
| Walk | `W` `A` `S` `D` or arrow keys |
| Look | Mouse (pointer lock) |
| Jump | `Space` |
| Sprint | `Shift` |
| Mine block | Left click |
| Place selected block | Right click |
| Select block | `1` – `5` (skyrock, moss, pitchstone, amber, emberglass) |
| Restart | `R` |
| Pause / resume | `Esc` releases the mouse; click the game to resume |
| Start / confirm | `Enter` |

## Run it locally

Requirements: Node 22 or newer (for the TypeScript server and hand-in program) and a desktop browser
with WebGL. The game itself has no build step, no package install, and no network requests: three.js
is vendored in `game/vendor/`.

```sh
node serve.ts                 # serves game/ at http://localhost:8080
node serve.ts --port 9000     # or another port
```

Then open `http://localhost:8080`. Use a fixed island with `?seed=7`, and stage the three screenshot
scenes with `?shot=start`, `?shot=play` or `?shot=end` (add `&seed=7` for a repeatable frame).

To assemble the hand-in exactly as the judge reads it:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` into `out/` and writes `out/dossier.json`. The dossier needs
3–4 PNG or JPEG stills in `screenshots/` (the first by name is the cover); without them the build
stops with an explanatory error. Outside the grader's container, `MAKEFUN_OUTPUT_DIR` stands in for
`/output`.

## Layout

| Path | What it is |
| --- | --- |
| `game/index.html` | The page, HUD, title/fall/pause screens and styling |
| `game/src/config.js` | Every tuning number: island shape, body, crumble clock, palette |
| `game/src/blocks.js` | The five block kinds and their procedural pixel-art textures |
| `game/src/world.js` | Seeded island generation, voxel grid, raycast and rim-wave clock |
| `game/src/player.js` | First-person movement, gravity and voxel collision |
| `game/src/input.js` | Keyboard, mouse and pointer lock |
| `game/src/render.js` | Sky, island instancing, crack tell, clouds, motes |
| `game/src/ui.js` | HUD, hotbar, toasts and screen switching |
| `game/src/sound.js` | Every sound, synthesised with WebAudio |
| `game/src/shots.js` | The `?shot=` start/play/end staged scenes |
| `game/src/main.js` | Boot, fixed-step loop, mining and placing, mode state machine |
| `game/vendor/three.min.js` | three.js r160, vendored so the game runs offline |
| `serve.ts` | Tiny local static server for `game/` |
| `main.ts` | Hand-in program: copies the game and writes the make.fun dossier |
| `shots.json` | The three screenshot scenes the capture harness requests |

MIT licensed — see [LICENSE](LICENSE).
