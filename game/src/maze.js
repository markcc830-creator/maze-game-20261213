// Maze generation and pathfinding for Lumenfall.
//
// A floor is a grid of cells carved by a recursive backtracker, then "braided":
// a few extra walls are knocked through to make loops. Those loop openings are
// the only places a locked door may sit, so a door can guard a shortcut or a
// hoard but can never seal off the only route — every floor stays solvable
// with no sigils at all, and sigils only make it faster and richer.

import { mulberry32, shuffle } from './rng.js';

export const TILE = { FLOOR: 0, WALL: 1, DOOR: 2 };

export const SIGILS = [
  { id: 'brass', name: 'Brass Sigil', color: '#f2b544', dark: '#8a5a12' },
  { id: 'tide', name: 'Tide Sigil', color: '#39c6c0', dark: '#116b68' },
  { id: 'violet', name: 'Violet Sigil', color: '#b07fe8', dark: '#5b338f' },
  { id: 'ember', name: 'Ember Sigil', color: '#f2704d', dark: '#8f3316' },
];

export const FLOORS = [
  { name: 'The Sunken Vestibule', cols: 15, rows: 11, sigils: 1, wraiths: 2, shards: 14, vents: 3, time: 150, braid: 0.10 },
  { name: 'Cistern of Bells', cols: 17, rows: 12, sigils: 2, wraiths: 3, shards: 18, vents: 5, time: 175, braid: 0.11 },
  { name: 'The Flooded Archive', cols: 19, rows: 13, sigils: 2, wraiths: 4, shards: 22, vents: 7, time: 200, braid: 0.12 },
  { name: 'Gardens of the Drowned', cols: 21, rows: 15, sigils: 3, wraiths: 5, shards: 26, vents: 9, time: 230, braid: 0.12 },
  { name: 'The Clockwork Deep', cols: 24, rows: 16, sigils: 3, wraiths: 6, shards: 30, vents: 12, time: 260, braid: 0.13 },
  { name: 'Heart of the Lantern', cols: 27, rows: 19, sigils: 4, wraiths: 8, shards: 36, vents: 15, time: 310, braid: 0.14 },
];

const idx = (tw, x, y) => y * tw + x;

// Breadth-first distances over passable tiles. `pass(x, y)` decides solidity,
// so callers can treat closed doors as walls or as open as they need.
export function bfsDistances(tw, th, pass, sx, sy) {
  const dist = new Int32Array(tw * th).fill(-1);
  const queue = [sx, sy];
  dist[idx(tw, sx, sy)] = 0;
  for (let head = 0; head < queue.length; head += 2) {
    const x = queue[head], y = queue[head + 1];
    const d = dist[idx(tw, x, y)] + 1;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= tw || ny >= th) continue;
      if (dist[idx(tw, nx, ny)] !== -1 || !pass(nx, ny)) continue;
      dist[idx(tw, nx, ny)] = d;
      queue.push(nx, ny);
    }
  }
  return dist;
}

export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Shortest tile path (inclusive of both ends), or null when unreachable.
export function bfsPath(tw, th, pass, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [[sx, sy]];
  const prev = new Int32Array(tw * th).fill(-2);
  prev[idx(tw, sx, sy)] = -1;
  const queue = [sx, sy];
  for (let head = 0; head < queue.length; head += 2) {
    const x = queue[head], y = queue[head + 1];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= tw || ny >= th) continue;
      if (prev[idx(tw, nx, ny)] !== -2 || !pass(nx, ny)) continue;
      prev[idx(tw, nx, ny)] = idx(tw, x, y);
      if (nx === tx && ny === ty) {
        const path = [];
        let cur = idx(tw, tx, ty);
        while (cur !== -1) {
          path.push([cur % tw, Math.floor(cur / tw)]);
          cur = prev[cur];
        }
        return path.reverse();
      }
      queue.push(nx, ny);
    }
  }
  return null;
}

export function generateFloor(level, seed) {
  const spec = FLOORS[level];
  const rng = mulberry32((seed ^ Math.imul(level + 1, 2654435761)) >>> 0);
  const { cols, rows } = spec;
  const tw = cols * 2 + 1, th = rows * 2 + 1;
  const tiles = new Uint8Array(tw * th).fill(TILE.WALL);

  // Recursive backtracker over cells (iterative, so big floors cannot blow the stack).
  const seen = new Uint8Array(cols * rows);
  const stack = [[0, rows - 1]];
  seen[(rows - 1) * cols] = 1;
  tiles[idx(tw, 1, th - 2)] = TILE.FLOOR;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || seen[ny * cols + nx]) continue;
      options.push([nx, ny, dx, dy]);
    }
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = options[Math.floor(rng() * options.length)];
    seen[ny * cols + nx] = 1;
    tiles[idx(tw, cx * 2 + 1 + dx, cy * 2 + 1 + dy)] = TILE.FLOOR;
    tiles[idx(tw, nx * 2 + 1, ny * 2 + 1)] = TILE.FLOOR;
    stack.push([nx, ny]);
  }

  // Braid: knock through some remaining internal walls to create loops.
  // Remember those tiles — they are the legal door sites.
  const loopTiles = [];
  for (let y = 1; y < th - 1; y++) {
    for (let x = 1; x < tw - 1; x++) {
      if (tiles[idx(tw, x, y)] !== TILE.WALL) continue;
      const horiz = tiles[idx(tw, x - 1, y)] === TILE.FLOOR && tiles[idx(tw, x + 1, y)] === TILE.FLOOR;
      const vert = tiles[idx(tw, x, y - 1)] === TILE.FLOOR && tiles[idx(tw, x, y + 1)] === TILE.FLOOR;
      if ((horiz || vert) && rng() < spec.braid) {
        tiles[idx(tw, x, y)] = TILE.FLOOR;
        loopTiles.push([x, y]);
      }
    }
  }

  const start = { x: 1, y: th - 2 };
  const passAll = (x, y) => tiles[idx(tw, x, y)] !== TILE.WALL;
  const dist = bfsDistances(tw, th, passAll, start.x, start.y);

  // The exit is the cell farthest (by walking) from where you enter.
  let exit = { x: tw - 2, y: 1 }, best = -1;
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const x = cx * 2 + 1, y = cy * 2 + 1;
      const d = dist[idx(tw, x, y)];
      if (d > best) { best = d; exit = { x, y }; }
    }
  }

  const taken = new Set([`${start.x},${start.y}`, `${exit.x},${exit.y}`]);
  const claim = (x, y) => taken.add(`${x},${y}`);
  const free = (x, y) => !taken.has(`${x},${y}`);

  // Sigils: far-flung cells, spread apart so each is its own expedition.
  const cellCandidates = [];
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const x = cx * 2 + 1, y = cy * 2 + 1;
      if (free(x, y)) cellCandidates.push({ x, y, d: dist[idx(tw, x, y)] });
    }
  }
  cellCandidates.sort((a, b) => b.d - a.d);
  const keys = [];
  for (let i = 0; i < spec.sigils; i++) {
    const pool = cellCandidates.filter(
      (c) => free(c.x, c.y) && c.d > best * 0.35 &&
        keys.every((k) => Math.abs(k.x - c.x) + Math.abs(k.y - c.y) > cols * 0.55),
    );
    const pick = pool[Math.floor(rng() * Math.min(pool.length, 14))] || cellCandidates.find((c) => free(c.x, c.y));
    keys.push({ x: pick.x, y: pick.y, sigil: i, taken: false });
    claim(pick.x, pick.y);
  }

  // Doors on loop tiles only (see header), coloured after a sigil of this floor.
  const doors = new Map();
  const doorSites = shuffle(rng, loopTiles.slice())
    .filter(([x, y]) => dist[idx(tw, x, y)] > 8);
  const doorCount = Math.min(doorSites.length, spec.sigils + 2);
  for (let i = 0; i < doorCount; i++) {
    const [x, y] = doorSites[i];
    const sigil = i % spec.sigils;
    tiles[idx(tw, x, y)] = TILE.DOOR;
    doors.set(`${x},${y}`, { x, y, sigil, open: false, anim: 0 });
    claim(x, y);
  }

  // Everything else scatters over ordinary floor tiles away from the entrance.
  const floorTiles = [];
  for (let y = 1; y < th - 1; y++) {
    for (let x = 1; x < tw - 1; x++) {
      if (tiles[idx(tw, x, y)] === TILE.FLOOR && free(x, y) && dist[idx(tw, x, y)] > 4) {
        floorTiles.push([x, y]);
      }
    }
  }
  shuffle(rng, floorTiles);
  const scatter = (count) => {
    const out = [];
    while (out.length < count && floorTiles.length) {
      const [x, y] = floorTiles.pop();
      if (!free(x, y)) continue;
      claim(x, y);
      out.push({ x, y });
    }
    return out;
  };

  const shards = scatter(spec.shards).map((s) => ({ ...s, taken: false, phase: rng() * Math.PI * 2 }));
  const vents = scatter(spec.vents).map((s) => ({ ...s, phase: rng() * 2.4 }));
  const hearts = scatter(level >= 2 ? 2 : 1).map((s) => ({ ...s, taken: false }));

  // Wraiths wake far from the entrance, spread out.
  const wraithSpawns = [];
  const farTiles = floorTiles
    .filter(([x, y]) => dist[idx(tw, x, y)] > best * 0.45)
    .sort((a, b) => dist[idx(tw, b[0], b[1])] - dist[idx(tw, a[0], a[1])]);
  for (const [x, y] of farTiles) {
    if (wraithSpawns.length >= spec.wraiths) break;
    if (wraithSpawns.every((w) => Math.abs(w.x - x) + Math.abs(w.y - y) > 9)) {
      wraithSpawns.push({ x, y });
    }
  }
  while (wraithSpawns.length < spec.wraiths && farTiles.length) {
    const [x, y] = farTiles.pop();
    wraithSpawns.push({ x, y });
  }

  let floorCount = 0;
  for (let i = 0; i < tiles.length; i++) if (tiles[i] !== TILE.WALL) floorCount++;

  return {
    level, spec, cols, rows, tw, th, tiles, doors,
    start, exit, keys, shards, vents, hearts, wraithSpawns,
    floorCount, solutionLength: best,
  };
}
