# Lumenfall — a lantern maze descent

Six procedurally generated floors beneath a drowned city. Each floor hides
sigils in its far corners; together they unseal the exit portal, and each one
opens the doors of its colour. Wraiths hunt you through the corridors, ember
vents erupt on a rhythm, and your lantern is always burning down.

Your cartographer's map fills in as you explore. Every run is timed and
counted: steps, lumen shards, charted percentage, score.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` statically).
Fully offline: no network, no assets, no libraries — canvas 2D and
synthesized WebAudio only.

- **WASD / arrows** — move (or **click a tile** to walk there)
- **Space / Shift** — dash (briefly slips through a wraith's grasp)
- **M** — cartographer's map · **P** — pause · **R** — restart floor · **N** — mute

## How a floor works

- The exit beacon is always visible, but the portal stays **sealed** until
  every sigil on the floor is gathered.
- Locked doors only ever guard loop shortcuts, so a floor is always solvable;
  sigils make it faster and richer.
- Shards chain into a combo; clearing a floor pays a lantern bonus for time
  left, map charted, and hearts kept.
- Floors grow from 15×11 to 27×19 cells, with more sigils, wraiths, and
  vents each descent. `?seed=N` replays a run; `?floor=N` starts deeper.

## Layout

- `game/index.html` + `game/src/*.js` — the game (`maze.js` generation and
  pathfinding, `render.js` all drawing, `main.js` state and input,
  `audio.js` synthesized sound, `shots.js` staged screenshot scenes)
- `screenshots/` — real renders of the game (`?shot=cover|deep|win|map`)
- `main.ts` — copies `game/` + `screenshots/` to the output directory and
  writes `dossier.json` via `vendor/makefun-game.ts`

MIT licensed; see `LICENSE`.
