# sunset-cove-kart-grand-prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/LilFannn/sunset-cove-kart-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/LilFannn/sunset-cove-kart-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Sunset Cove Kart Grand Prix**, a complete top-down kart racer built for make.fun's [Make the best kart racer game](https://make.fun/bounty/best-kart-racer-game-20261222-1600) bounty.

Eight karts, three laps of a sunset coastal circuit — start straight by the sea, a grandstand, a lighthouse, red-and-white kerbs, and one narrow dirt shortcut that cuts the Cove S-bend if you dare. You start 4th on the grid; the first corner is a fight.

- **Drift boosts** — hold Shift through a corner, watch the sparks turn blue → orange → violet, release for a boost sized to your charge.
- **Item boxes** — a position-aware roulette deals a **Turbo Star**, a homing **Comet** that spins a rival out, a **Bubble Shield**, or a **Banana Peel** to drop behind you. Leaders get defence; the back of the pack gets comebacks.
- **Rivals with intent** — seven AI drivers run racing lines, brake for curvature, drift the fast corners, dive for item rows, fire their items, and rubber-band gently so the pack stays a race.
- **A complete race** — countdown lights, lap counter, live position + standings, minimap, speedometer, best lap, final-lap and wrong-way warnings, off-track sand slowdown, boost pads, spin-outs, and a podium results table with times and gaps.
- **All original** — hand-drawn Canvas 2D art, synthesised WebAudio (engine, beeps, pickups, fanfare), no libraries, no assets, no network, no build step.

Controls: ↑↓←→ / WASD drive · **Shift/Space** drift · **E** (or click) use item · P pause · R restart · M mute · Enter/click to start.

## Run it

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
python3 -m http.server --directory game
# then open http://localhost:8000
```

Hand-in check (Node 22.18+):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are real renders of the game staged via `?shot=cover|title|race|result`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
