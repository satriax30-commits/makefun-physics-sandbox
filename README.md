# WRECKYARD — Beam, Ball & Boom Physics Sandbox

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/satriax30-commits/makefun-physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/satriax30-commits/makefun-physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

A junkyard physics sandbox that runs offline in a desktop browser from its own files —
no network, no build step, keyboard + mouse. Built for the
[make.fun bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300):
*Make the best physics sandbox game*.

## What it is

You are the foreman of a scrapyard. Place beams, crates, steel balls, wheels and ropes,
bolt things down, then press **Space** and watch your construction hold — or snap, tumble
and explode. Beams weld where they touch, glow red as their welds strain, and snap when
the load gets too much. Three challenges with three stars each, plus a free-play yard:

1. **Gap Runner** — bridge the 320px canyon so the steel ball rolls to the green flag.
   40 scrap or less earns 3 stars.
2. **Crate Avalanche** — topple the 9-crate tower with 3 bombs. 1 bomb earns 3 stars.
3. **Ramp Racer** — build a wheeled cart, roll it down the ramp, ring the bell.
   Under 12 seconds earns 3 stars.
4. **Open Yard** — free play with 200 scrap and unlimited bombs.

## Controls

| Input | Does |
|---|---|
| Mouse | Build, drag beams and ropes, grab parts, click the toolbar |
| `1`–`9` | Beam · Crate · Ball · Wheel · Rope · Pin · Bomb · Grab · Erase |
| `Space` | Run / pause the physics (build ↔ play) |
| `W` (hold) | Drive the wheels |
| `G` | Cycle gravity: Moon 0.4g · Earth 1.0g · Jupiter 2.2g |
| `R` | Reset the challenge |
| `P` / `Esc` | Pause |
| `H` | Help panel |
| `M` | Mute |

Every part costs scrap from the challenge budget; erasing a part refunds it. Sounds are
synthesized live with WebAudio — there are no audio files.

## How it works

- `game/src/physics.js` — the engine: circles and oriented boxes under gravity, solved
  with sequential impulses (circle–circle, circle–box, box–box by SAT), breakable weld
  joints that pin two bodies at an anchor and hold their relative angle, and ropes.
- `game/src/world.js` — the rules: the nine tools, scrap budgets, bombs, the three
  challenges and their win checks, particles and floating text.
- `game/src/render.js` — the painter: sky, hills, canyon, wood grain, steel, crate
  planks, tyre spokes, the build toolbar, top bar and title / challenge / win screens.
- `game/src/input.js` — keyboard + pointer, reported in logical field coordinates.
- `game/src/audio.js` — synthesized thuds, snaps, booms, bell rings and win chimes.
- `game/src/shots.js` — the four screenshot scenes, played forward from the real rules.
- `game/src/main.js` — boot and the fixed-step loop.

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to
`/output` and writes `/output/dossier.json` with the vendored `vendor/makefun-game.ts`.

## Play it

Serve `game/` with any static server and open `index.html`, for example:

```sh
node serve.ts   # from the kit: serves game/ on http://localhost:8080
```

Screenshot scenes (deterministic, `?seed=1`):

- `?shot=motion&seed=1` — three balls rolling over the beam bridge
- `?shot=collapse&seed=1` — the 9-crate tower mid-collapse after one bomb
- `?shot=toolbar&seed=1` — build mode, ghost beam dragged, toolbar on show
- `?shot=result&seed=1` — Gap Runner won: ball at the flag, 3 stars, confetti

## License

MIT — see [LICENSE](LICENSE).
