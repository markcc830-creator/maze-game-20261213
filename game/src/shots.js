// Staged scenes for screenshots: ?shot=cover|deep|win|map&seed=N loads a real
// floor, walks the keeper part-way along its true solution path (charting the
// map as a player would), collects what lies along the way, and freezes the
// frame. Nothing here draws anything itself — every pixel is the game's own
// renderer showing a genuine state of play.

import { TILE, bfsPath } from './maze.js';

function solutionPath(s) {
  const f = s.floor;
  return bfsPath(f.tw, f.th, (x, y) => f.tiles[y * f.tw + x] !== TILE.WALL,
    f.start.x, f.start.y, f.exit.x, f.exit.y) || [[f.start.x, f.start.y]];
}

// Walk a fraction of the solution, charting and looting along the way.
function walkSolution(s, api, fraction, revealRadius = 3.1) {
  const f = s.floor;
  const path = solutionPath(s);
  const upto = Math.max(1, Math.floor(path.length * fraction));
  for (let i = 0; i < upto; i++) {
    api.revealAt(path[i][0] + 0.5, path[i][1] + 0.5, revealRadius);
  }
  const [px, py] = path[upto - 1];
  s.player.x = px + 0.5;
  s.player.y = py + 0.5;
  s.player.faceX = 1;
  s.player.faceY = 0;
  s.steps = upto + Math.floor(upto * 0.35); // detours and dead ends happened
  let shards = 0;
  for (const shard of f.shards) {
    const onPath = path.slice(0, upto).some(([x, y]) => Math.abs(x - shard.x) + Math.abs(y - shard.y) <= 1);
    if (onPath && shards < 9) { shard.taken = true; shards++; }
  }
  s.shardsGot = shards;
  return path;
}

function placeWraith(s, i, x, y, aggro) {
  const w = s.wraiths[i];
  if (!w) return;
  w.x = x + 0.5;
  w.y = y + 0.5;
  w.aggro = aggro;
}

export function stageShot(s, api, name) {
  s.frozen = true;
  s.tGlobal = 14.25;
  s.messages = [];

  if (name === 'cover') {
    api.loadFloor(0);
    const path = walkSolution(s, api, 0.46, 4.0);
    const ahead = path[Math.min(path.length - 1, Math.floor(path.length * 0.46) + 7)];
    placeWraith(s, 0, ahead[0], ahead[1], true);
    s.hearts = 3;
    s.score = 1250;
    s.timeLeft = 104;
    s.floorTime = 46;
    s.elapsed = 46;
    api.message('The Brass Sigil is still out there — follow its beam of light', '#f2b544');
    api.burst(s.player.x, s.player.y, '#ffd98a', 14);
    s.mode = 'playing';
  } else if (name === 'deep') {
    api.loadFloor(3);
    const path = walkSolution(s, api, 0.58, 4.1);
    // Two sigils already won: their doors stand open.
    s.sigilsHeld = [true, true, false, false];
    for (const key of s.floor.keys) if (key.sigil < 2) key.taken = true;
    for (const door of s.floor.doors.values()) {
      if (door.sigil < 2) { door.open = true; door.anim = 1; }
    }
    const at = Math.floor(path.length * 0.58);
    const near1 = path[Math.min(path.length - 1, at + 5)];
    const near2 = path[Math.max(0, at - 6)];
    placeWraith(s, 0, near1[0], near1[1], true);
    placeWraith(s, 1, near2[0], near2[1], true);
    s.hearts = 2;
    s.score = 6840;
    s.timeLeft = 96;
    s.floorTime = 134;
    s.elapsed = 812;
    s.totalShards = 41;
    api.message('One Violet Sigil remains — and the wraiths have your scent!', '#b07fe8');
    api.burst(s.player.x, s.player.y, '#7fd8d2', 12);
    s.mode = 'playing';
  } else if (name === 'win') {
    api.loadFloor(1);
    walkSolution(s, api, 1, 4.0);
    s.player.x = s.floor.exit.x + 0.5;
    s.player.y = s.floor.exit.y + 0.5;
    s.sigilsHeld = [true, true, false, false];
    for (const key of s.floor.keys) key.taken = true;
    for (const door of s.floor.doors.values()) { door.open = true; door.anim = 1; }
    s.hearts = 3;
    s.score = 3980;
    s.timeLeft = 61;
    s.floorTime = 114;
    s.elapsed = 228;
    s.lastClear = {
      floorTime: 114, steps: s.steps,
      exploredPct: Math.round((s.exploredCount / s.floor.floorCount) * 100),
      shards: s.shardsGot, bonus: 610,
    };
    api.burst(s.player.x, s.player.y, '#7fe8c8', 26);
    s.mode = 'clear';
  } else if (name === 'map') {
    api.loadFloor(2);
    const path = walkSolution(s, api, 0.66, 3.6);
    // Chart some side branches too, as a thorough explorer would.
    for (let i = 0; i < path.length; i += 6) {
      api.revealAt(path[i][0] + 0.5, path[i][1] + 0.5, 4.4);
    }
    s.sigilsHeld = [true, false, false, false];
    for (const key of s.floor.keys) if (key.sigil === 0) key.taken = true;
    for (const door of s.floor.doors.values()) {
      if (door.sigil === 0) { door.open = true; door.anim = 1; }
    }
    s.hearts = 3;
    s.score = 4720;
    s.timeLeft = 118;
    s.floorTime = 82;
    s.elapsed = 531;
    s.mode = 'map';
  }
}
