// Lumenfall — a lantern maze descent.
//
// Six procedurally generated floors beneath a drowned city. Each floor hides
// sigils in its far corners; together they unseal the exit portal, and each
// one opens the doors of its colour. Wraiths hunt you through the corridors,
// ember vents erupt on a rhythm, and your lantern is always burning down.
// Your cartographer's map fills in as you explore (M), every run is timed
// and counted — steps, shards, charted percentage, score.
//
// Controls: WASD / arrows or click a tile to walk there, Space to dash,
// M map, P pause, R restart floor. Fully offline, no assets, no network.

import { TILE, SIGILS, FLOORS, generateFloor, bfsPath } from './maze.js';
import { draw, MAZE, W, H } from './render.js';
import { ensureAudio, toggleMute, sfx } from './audio.js';
import { stageShot } from './shots.js';
import { clamp, dist2 } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261213;

const s = {
  mode: 'menu',
  seed,
  level: 0,
  floor: null,
  tile: 24, ox: 0, oy: 0,
  player: null,
  wraiths: [],
  explored: null, exploredCount: 0,
  hearts: 3, maxHearts: 3,
  score: 0, scoreAtFloorStart: 0,
  shardsGot: 0, totalShards: 0, totalSteps: 0,
  totalsAtFloorStart: { shards: 0, steps: 0 },
  sigilsHeld: [false, false, false, false],
  timeLeft: 0, floorTime: 0, elapsed: 0,
  steps: 0, lastTile: '',
  particles: [], floaters: [], messages: [],
  buttons: [], mouse: { x: -99, y: -99 },
  waypoint: null, walkPath: null,
  combo: 0, comboTimer: 0,
  shake: 0, hurtFlash: 0,
  tGlobal: 0, frozen: false,
  lastClear: null, deathCause: '',
  sealedCooldown: 0, doorHintCooldown: 0, bumpCooldown: 0,
};

const keysDown = new Set();

function layout() {
  const f = s.floor;
  s.tile = Math.floor(Math.min((MAZE.w - 28) / f.tw, (MAZE.h - 28) / f.th));
  s.ox = MAZE.x + (MAZE.w - s.tile * f.tw) / 2;
  s.oy = MAZE.y + (MAZE.h - s.tile * f.th) / 2;
}

function revealAt(x, y, radius) {
  const f = s.floor;
  const x0 = Math.max(0, Math.floor(x - radius)), x1 = Math.min(f.tw - 1, Math.ceil(x + radius));
  const y0 = Math.max(0, Math.floor(y - radius)), y1 = Math.min(f.th - 1, Math.ceil(y + radius));
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (dist2(tx + 0.5, ty + 0.5, x, y) > radius * radius) continue;
      const i = ty * f.tw + tx;
      if (!s.explored[i]) {
        s.explored[i] = 1;
        if (f.tiles[i] !== TILE.WALL) s.exploredCount++;
      }
    }
  }
}

function message(text, color) {
  s.messages.push({ text, t: 3.4, color });
  if (s.messages.length > 2) s.messages.shift();
}

function burst(x, y, color, count, speed = 2.6) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * speed;
    s.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6,
      life: 0.5 + Math.random() * 0.6, maxLife: 1.1,
      size: 1.6 + Math.random() * 2.6, color,
    });
  }
}

function floater(x, y, text, color = '#ffe1a1') {
  s.floaters.push({ x, y: y - 0.4, text, color, life: 1.15 });
}

function loadFloor(level) {
  s.level = level;
  s.floor = generateFloor(level, s.seed);
  layout();
  s.explored = new Uint8Array(s.floor.tw * s.floor.th);
  s.exploredCount = 0;
  s.player = {
    x: s.floor.start.x + 0.5, y: s.floor.start.y + 0.5,
    vx: 0, vy: 0, kbx: 0, kby: 0,
    faceX: 1, faceY: 0, moving: false, stepPhase: 0,
    invuln: 0, dashCd: 0, dashT: 0, dashX: 1, dashY: 0,
  };
  s.wraiths = s.floor.wraithSpawns.map((w, i) => ({
    x: w.x + 0.5, y: w.y + 0.5, path: null, wp: 0,
    repath: i * 0.13, aggro: false, phase: i * 1.7, wander: null,
  }));
  s.sigilsHeld = [false, false, false, false];
  s.shardsGot = 0;
  s.steps = 0;
  s.lastTile = `${s.floor.start.x},${s.floor.start.y}`;
  s.timeLeft = s.floor.spec.time;
  s.floorTime = 0;
  s.combo = 0;
  s.waypoint = null;
  s.walkPath = null;
  s.particles = [];
  s.floaters = [];
  s.scoreAtFloorStart = s.score;
  s.totalsAtFloorStart = { shards: s.totalShards, steps: s.totalSteps };
  revealAt(s.player.x, s.player.y, 3.6);
}

function newRun() {
  s.score = 0;
  s.hearts = s.maxHearts;
  s.elapsed = 0;
  s.totalShards = 0;
  s.totalSteps = 0;
  loadFloor(0);
  s.mode = 'playing';
  message(`Floor 1 — ${FLOORS[0].name}. Find the Brass Sigil!`, '#f2b544');
}

function retryFloor() {
  s.score = s.scoreAtFloorStart;
  s.totalShards = s.totalsAtFloorStart.shards;
  s.totalSteps = s.totalsAtFloorStart.steps;
  s.hearts = s.maxHearts;
  loadFloor(s.level);
  s.mode = 'playing';
  message(`Back to the entrance of ${s.floor.spec.name}.`, '#7fd8d2');
}

function nextFloor() {
  s.hearts = Math.min(s.maxHearts, s.hearts + 1);
  loadFloor(s.level + 1);
  s.mode = 'playing';
  message(`Floor ${s.level + 1} — ${s.floor.spec.name}. ${s.floor.spec.sigils} sigils hide here.`, '#7fd8d2');
}

function passable(x, y) {
  const f = s.floor;
  if (x < 0 || y < 0 || x >= f.tw || y >= f.th) return false;
  const kind = f.tiles[y * f.tw + x];
  if (kind === TILE.WALL) return false;
  if (kind === TILE.DOOR) {
    const door = f.doors.get(`${x},${y}`);
    return !!(door && door.open);
  }
  return true;
}

function circleHitsWall(x, y, r) {
  const x0 = Math.floor(x - r), x1 = Math.floor(x + r);
  const y0 = Math.floor(y - r), y1 = Math.floor(y + r);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (passable(tx, ty)) continue;
      const nx = clamp(x, tx, tx + 1), ny = clamp(y, ty, ty + 1);
      if (dist2(x, y, nx, ny) < r * r) return true;
    }
  }
  return false;
}

function hurt(cause, fromX, fromY) {
  const p = s.player;
  if (p.invuln > 0 || s.mode !== 'playing') return;
  s.hearts--;
  p.invuln = 1.3;
  s.hurtFlash = 1;
  s.shake = 0.7;
  s.combo = 0;
  const dx = p.x - fromX, dy = p.y - fromY;
  const len = Math.hypot(dx, dy) || 1;
  p.kbx = (dx / len) * 7;
  p.kby = (dy / len) * 7;
  burst(p.x, p.y, '#f2566e', 16, 3.2);
  sfx.hurt();
  if (s.hearts <= 0) {
    s.deathCause = cause;
    s.mode = 'over';
    sfx.over();
  } else {
    message(`${cause} ${s.hearts} heart${s.hearts === 1 ? '' : 's'} left!`, '#f2566e');
  }
}

function clearFloor() {
  const exploredPct = Math.round((s.exploredCount / s.floor.floorCount) * 100);
  const bonus = Math.round(s.timeLeft) * 10 + exploredPct * 5 + s.hearts * 100;
  s.score += bonus;
  s.lastClear = {
    floorTime: s.floorTime, steps: s.steps, exploredPct,
    shards: s.shardsGot, bonus,
  };
  burst(s.player.x, s.player.y, '#7fe8c8', 34, 3.6);
  burst(s.player.x, s.player.y, '#ffd98a', 22, 2.6);
  s.mode = s.level >= FLOORS.length - 1 ? 'victory' : 'clear';
  sfx.clear();
}

function tryDash() {
  const p = s.player;
  if (s.mode !== 'playing' || p.dashCd > 0) return;
  let dx = (keysDown.has('right') ? 1 : 0) - (keysDown.has('left') ? 1 : 0);
  let dy = (keysDown.has('down') ? 1 : 0) - (keysDown.has('up') ? 1 : 0);
  if (!dx && !dy) { dx = p.faceX; dy = p.faceY; }
  const len = Math.hypot(dx, dy) || 1;
  p.dashX = dx / len;
  p.dashY = dy / len;
  p.dashT = 0.19;
  p.dashCd = 1.6;
  p.invuln = Math.max(p.invuln, 0.24); // a dash slips through a wraith's grasp
  s.walkPath = null;
  s.waypoint = null;
  sfx.dash();
}

function updatePlayer(dt) {
  const p = s.player;
  let dx = (keysDown.has('right') ? 1 : 0) - (keysDown.has('left') ? 1 : 0);
  let dy = (keysDown.has('down') ? 1 : 0) - (keysDown.has('up') ? 1 : 0);
  if (dx || dy) { s.walkPath = null; s.waypoint = null; }

  // click-to-walk: follow the charted path tile by tile
  if (!dx && !dy && s.walkPath && s.walkPath.length) {
    const [tx, ty] = s.walkPath[0];
    const gx = tx + 0.5 - p.x, gy = ty + 0.5 - p.y;
    if (Math.hypot(gx, gy) < 0.09) s.walkPath.shift();
    else { dx = gx; dy = gy; }
    if (!s.walkPath.length) { s.walkPath = null; s.waypoint = null; }
  }

  const len = Math.hypot(dx, dy);
  const speed = p.dashT > 0 ? 12.5 : 5.5;
  let mx = 0, my = 0;
  if (p.dashT > 0) {
    mx = p.dashX * speed;
    my = p.dashY * speed;
    burst(p.x, p.y + 0.2, 'rgba(127,216,210,0.8)', 2, 0.7);
  } else if (len > 0) {
    mx = (dx / len) * speed;
    my = (dy / len) * speed;
    p.faceX = dx / len;
    p.faceY = dy / len;
  }
  mx += p.kbx;
  my += p.kby;
  p.kbx *= Math.pow(0.0015, dt);
  p.kby *= Math.pow(0.0015, dt);
  p.vx = mx;
  p.vy = my;

  // sub-stepped, axis-separated movement: smooth sliding along walls,
  // and a clear bump (dust, thud, tiny shake) when you run into one
  const r = 0.3;
  const steps = Math.max(1, Math.ceil((Math.hypot(mx, my) * dt) / 0.045));
  let blocked = false;
  for (let i = 0; i < steps; i++) {
    const stepX = (mx * dt) / steps, stepY = (my * dt) / steps;
    if (stepX && !circleHitsWall(p.x + stepX, p.y, r)) p.x += stepX;
    else if (stepX && Math.abs(mx) > 2) blocked = true;
    if (stepY && !circleHitsWall(p.x, p.y + stepY, r)) p.y += stepY;
    else if (stepY && Math.abs(my) > 2) blocked = true;
  }
  p.moving = Math.hypot(mx, my) > 0.4 && !blocked;
  if (p.moving) {
    const prevPhase = p.stepPhase;
    p.stepPhase += dt * (p.dashT > 0 ? 17 : 10.5);
    if (Math.floor(prevPhase / Math.PI) !== Math.floor(p.stepPhase / Math.PI)) sfx.step();
  }
  if (blocked && s.bumpCooldown <= 0 && (dx || dy)) {
    s.bumpCooldown = 0.32;
    s.shake = Math.max(s.shake, 0.16);
    burst(p.x + p.faceX * 0.35, p.y + p.faceY * 0.35, 'rgba(170,190,230,0.8)', 5, 1.1);
    sfx.bump();
  }

  p.invuln = Math.max(0, p.invuln - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.dashT = Math.max(0, p.dashT - dt);

  const tileKey = `${Math.floor(p.x)},${Math.floor(p.y)}`;
  if (tileKey !== s.lastTile) {
    s.lastTile = tileKey;
    s.steps++;
    s.totalSteps++;
  }
  revealAt(p.x, p.y, 3.6);
}

function updateWraiths(dt) {
  const p = s.player;
  const ptx = Math.floor(p.x), pty = Math.floor(p.y);
  for (const w of s.wraiths) {
    w.repath -= dt;
    if (w.repath <= 0) {
      w.repath = 0.45;
      const wtx = Math.floor(w.x), wty = Math.floor(w.y);
      const hunt = bfsPath(s.floor.tw, s.floor.th, passable, wtx, wty, ptx, pty);
      w.aggro = !!(hunt && hunt.length <= 17);
      if (w.aggro) {
        w.path = hunt;
        w.wp = 1;
      } else if (!w.path || w.wp >= w.path.length) {
        // drift: pick a random reachable tile nearby and float toward it
        const tx = clamp(wtx + Math.floor(Math.random() * 13) - 6, 1, s.floor.tw - 2);
        const ty = clamp(wty + Math.floor(Math.random() * 13) - 6, 1, s.floor.th - 2);
        w.path = passable(tx, ty)
          ? bfsPath(s.floor.tw, s.floor.th, passable, wtx, wty, tx, ty)
          : null;
        w.wp = 1;
      }
    }
    if (w.path && w.wp < w.path.length) {
      const [tx, ty] = w.path[w.wp];
      const gx = tx + 0.5 - w.x, gy = ty + 0.5 - w.y;
      const d = Math.hypot(gx, gy);
      const speed = (w.aggro ? 3.35 : 1.9) + s.level * 0.22;
      if (d < 0.07) w.wp++;
      else {
        w.x += (gx / d) * speed * dt;
        w.y += (gy / d) * speed * dt;
      }
    }
    if (Math.random() < dt * 6) {
      s.particles.push({
        x: w.x, y: w.y + 0.3, vx: 0, vy: 0.5,
        life: 0.6, maxLife: 0.6, size: 2.4, color: 'rgba(167,127,232,0.55)',
      });
    }
    if (dist2(w.x, w.y, p.x, p.y) < 0.6 * 0.6) {
      hurt('A wraith tore at your light!', w.x, w.y);
    }
  }
}

function updatePickupsAndHazards(dt) {
  const p = s.player, f = s.floor;
  s.comboTimer -= dt;
  if (s.comboTimer <= 0) s.combo = 0;

  for (const shard of f.shards) {
    if (shard.taken) continue;
    if (dist2(shard.x + 0.5, shard.y + 0.5, p.x, p.y) < 0.55 * 0.55) {
      shard.taken = true;
      s.shardsGot++;
      s.totalShards++;
      s.combo++;
      s.comboTimer = 4;
      const gain = 50 + Math.min(s.combo - 1, 10) * 10;
      s.score += gain;
      floater(shard.x + 0.5, shard.y + 0.5, `+${gain}${s.combo > 2 ? `  ×${s.combo}` : ''}`);
      burst(shard.x + 0.5, shard.y + 0.5, '#ffd98a', 10, 2);
      sfx.shard(s.combo);
    }
  }
  for (const key of f.keys) {
    if (key.taken) continue;
    if (dist2(key.x + 0.5, key.y + 0.5, p.x, p.y) < 0.62 * 0.62) {
      key.taken = true;
      s.sigilsHeld[key.sigil] = true;
      s.score += 300;
      const sig = SIGILS[key.sigil];
      burst(key.x + 0.5, key.y + 0.5, sig.color, 26, 3);
      floater(key.x + 0.5, key.y + 0.5, `${sig.name}!`, sig.color);
      sfx.sigil();
      let opened = 0;
      for (const door of f.doors.values()) {
        if (door.sigil === key.sigil && !door.open) { door.open = true; opened++; }
      }
      if (opened) sfx.door();
      const held = s.sigilsHeld.filter(Boolean).length;
      if (held >= f.spec.sigils) {
        message('All sigils gathered — the exit portal is OPEN!', '#7fe8c8');
      } else {
        message(`${sig.name} claimed${opened ? ` — ${opened} door${opened === 1 ? '' : 's'} grind open` : ''}. ${f.spec.sigils - held} to go.`, sig.color);
      }
    }
  }
  for (const heart of f.hearts) {
    if (heart.taken) continue;
    if (dist2(heart.x + 0.5, heart.y + 0.5, p.x, p.y) < 0.58 * 0.58) {
      heart.taken = true;
      if (s.hearts < s.maxHearts) {
        s.hearts++;
        floater(heart.x + 0.5, heart.y + 0.5, '+1 heart', '#ff8fa0');
        message('The ember heart mends you.', '#ff8fa0');
      } else {
        s.score += 200;
        floater(heart.x + 0.5, heart.y + 0.5, '+200', '#ff8fa0');
      }
      burst(heart.x + 0.5, heart.y + 0.5, '#f2566e', 14, 2.2);
      sfx.heart();
    }
  }

  // ember vents
  for (const vent of f.vents) {
    const cycle = (s.tGlobal + vent.phase) % 2.4;
    if (cycle > 1.7 && dist2(vent.x + 0.5, vent.y + 0.5, p.x, p.y) < 0.46 * 0.46) {
      hurt('An ember vent caught you!', vent.x + 0.5, vent.y + 0.5);
    }
  }

  // locked-door hint
  if (s.doorHintCooldown > 0) s.doorHintCooldown -= dt;
  else {
    for (const door of f.doors.values()) {
      if (door.open) continue;
      if (dist2(door.x + 0.5, door.y + 0.5, p.x, p.y) < 1.15 * 1.15) {
        const sig = SIGILS[door.sigil];
        message(`Sealed by the ${sig.name} — find it to pass.`, sig.color);
        s.doorHintCooldown = 5;
        break;
      }
    }
  }

  // the exit
  const ex = f.exit.x + 0.5, ey = f.exit.y + 0.5;
  if (dist2(ex, ey, p.x, p.y) < 0.52 * 0.52) {
    if (s.sigilsHeld.filter(Boolean).length >= f.spec.sigils) {
      clearFloor();
    } else if (s.sealedCooldown <= 0) {
      s.sealedCooldown = 3;
      const missing = f.spec.sigils - s.sigilsHeld.filter(Boolean).length;
      message(`The portal is sealed — ${missing} sigil${missing === 1 ? '' : 's'} still missing.`, '#a9bde0');
      sfx.sealed();
      burst(ex, ey, 'rgba(150,175,225,0.9)', 10, 1.6);
    }
  }
  if (s.sealedCooldown > 0) s.sealedCooldown -= dt;
}

function update(dt) {
  s.tGlobal += dt;
  s.shake = Math.max(0, s.shake - dt * 2.4);
  s.hurtFlash = Math.max(0, s.hurtFlash - dt * 2.2);
  s.bumpCooldown = Math.max(0, s.bumpCooldown - dt);
  for (const m of s.messages) m.t -= dt;
  s.messages = s.messages.filter((m) => m.t > 0);
  for (const p of s.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 2.2 * dt;
    p.life -= dt;
  }
  s.particles = s.particles.filter((p) => p.life > 0);
  for (const fl of s.floaters) {
    fl.y -= dt * 0.85;
    fl.life -= dt;
  }
  s.floaters = s.floaters.filter((fl) => fl.life > 0);
  for (const door of s.floor.doors.values()) {
    if (door.open && door.anim < 1) door.anim = Math.min(1, door.anim + dt * 1.8);
  }

  if (s.mode !== 'playing') return;
  s.elapsed += dt;
  s.floorTime += dt;
  s.timeLeft -= dt;
  if (s.timeLeft <= 0) {
    s.timeLeft = 0;
    s.deathCause = 'Your lantern burned down to darkness.';
    s.mode = 'over';
    sfx.over();
    return;
  }
  if (Math.random() < dt * 2.2) { // drifting dust in the lantern light
    s.particles.push({
      x: s.player.x + (Math.random() - 0.5) * 7,
      y: s.player.y + (Math.random() - 0.5) * 7,
      vx: 0.12, vy: -0.08, life: 2.4, maxLife: 2.4,
      size: 1.3, color: 'rgba(255,217,138,0.5)',
    });
  }
  updatePlayer(dt);
  updateWraiths(dt);
  if (s.mode === 'playing') updatePickupsAndHazards(dt);
}

// ---------- input ----------

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
};

function doAction(action) {
  ensureAudio();
  sfx.click();
  if (action === 'start' || action === 'again') newRun();
  else if (action === 'next') nextFloor();
  else if (action === 'retry') retryFloor();
  else if (action === 'resume' || action === 'close-map') s.mode = 'playing';
}

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
  ensureAudio();
  const dir = KEYMAP[e.code];
  if (dir) keysDown.add(dir);
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') tryDash();
  else if (e.code === 'Enter') {
    if (s.mode === 'menu' || s.mode === 'victory' || s.mode === 'over') newRun();
    else if (s.mode === 'clear') nextFloor();
  } else if (e.code === 'KeyR') {
    if (['playing', 'paused', 'over', 'map'].includes(s.mode)) retryFloor();
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (s.mode === 'playing') s.mode = 'paused';
    else if (s.mode === 'paused' || s.mode === 'map') s.mode = 'playing';
  } else if (e.code === 'KeyM' || e.code === 'Tab') {
    if (s.mode === 'playing') s.mode = 'map';
    else if (s.mode === 'map') s.mode = 'playing';
  } else if (e.code === 'KeyN') {
    message(toggleMute() ? 'Sound off' : 'Sound on', '#93a8d4');
  }
});
window.addEventListener('keyup', (e) => {
  const dir = KEYMAP[e.code];
  if (dir) keysDown.delete(dir);
});
window.addEventListener('blur', () => keysDown.clear());

function canvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * W,
    y: ((e.clientY - rect.top) / rect.height) * H,
  };
}
canvas.addEventListener('mousemove', (e) => { s.mouse = canvasPos(e); });
canvas.addEventListener('mousedown', (e) => {
  ensureAudio();
  const pos = canvasPos(e);
  s.mouse = pos;
  for (const b of s.buttons) {
    if (pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h) {
      doAction(b.action);
      return;
    }
  }
  if (s.mode !== 'playing') return;
  const tx = Math.floor((pos.x - s.ox) / s.tile);
  const ty = Math.floor((pos.y - s.oy) / s.tile);
  if (!passable(tx, ty)) return;
  const path = bfsPath(s.floor.tw, s.floor.th, passable,
    Math.floor(s.player.x), Math.floor(s.player.y), tx, ty);
  if (path && path.length > 1) {
    s.walkPath = path.slice(1);
    s.waypoint = { x: tx, y: ty };
    burst(tx + 0.5, ty + 0.5, '#ffd98a', 6, 1.2);
  }
});

function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// ---------- boot & loop ----------

loadFloor(0);
const shot = params.get('shot');
if (shot) {
  stageShot(s, { loadFloor, revealAt, message, burst }, shot);
} else if (params.get('floor')) {
  const level = clamp(Number(params.get('floor')) - 1 || 0, 0, FLOORS.length - 1);
  loadFloor(level);
  s.mode = 'playing';
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!s.frozen) update(dt);
  draw(ctx, s);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
