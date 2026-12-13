// All drawing for Lumenfall: the maze, its inhabitants, the HUD, the
// cartographer's map that fills in as you explore, and every overlay screen.
// Pure canvas 2D, no images — every sprite is vector shapes drawn here.

import { TILE, SIGILS, FLOORS } from './maze.js';
import { hash2, clamp } from './rng.js';

export const W = 1280, H = 720;
export const MAZE = { x: 24, y: 88, w: 884, h: 608 };
export const SIDE = { x: 924, y: 88, w: 332, h: 608 };

const PALETTES = [
  { wall: '#33456e', wallTop: '#4d6396', wallDark: '#35497a', floorA: '#1e2f52', floorB: '#1a2947', litA: '#2c4472', litB: '#273d68', accent: '#f2b544' },
  { wall: '#2c4f5e', wallTop: '#43788c', wallDark: '#2c5563', floorA: '#1a3642', floorB: '#162f3a', litA: '#26505f', litB: '#214856', accent: '#39c6c0' },
  { wall: '#443a6e', wallTop: '#64549c', wallDark: '#463a7d', floorA: '#28204a', floorB: '#221b40', litA: '#3a2f6b', litB: '#332a5f', accent: '#b07fe8' },
  { wall: '#3d7a5a', wallTop: '#5cab83', wallDark: '#357052', floorA: '#1a3828', floorB: '#163021', litA: '#28543e', litB: '#224a36', accent: '#7fe8a8' },
  { wall: '#5e4630', wallTop: '#8a6a48', wallDark: '#634a2e', floorA: '#382a1a', floorB: '#312416', litA: '#54402a', litB: '#4a3824', accent: '#f2b544' },
  { wall: '#5e2f42', wallTop: '#8a4763', wallDark: '#633144', floorA: '#381c29', floorB: '#311824', litA: '#54303f', litB: '#4a2a38', accent: '#f2704d' },
];

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", system-ui, -apple-system, sans-serif';

export function fmtTime(sec) {
  sec = Math.max(0, Math.ceil(sec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function text(ctx, str, x, y, { font = `600 15px ${SANS}`, color = '#dbe6ff', align = 'left', alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

function panel(ctx, x, y, w, h, fill = 'rgba(13,20,38,0.92)', stroke = '#2a3c63') {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function button(ctx, s, x, y, w, h, label, action, primary = false) {
  const hover = s.mouse.x >= x && s.mouse.x <= x + w && s.mouse.y >= y && s.mouse.y <= y + h;
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = primary ? (hover ? '#ffc65e' : '#f2b544') : (hover ? '#2c4069' : '#1c2a4a');
  ctx.fill();
  ctx.strokeStyle = primary ? '#ffe1a1' : '#3d5791';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, {
    font: `700 17px ${SANS}`, color: primary ? '#3a2703' : '#e6efff', align: 'center',
  });
  s.buttons.push({ x, y, w, h, action });
}

// ---------- small icons ----------

export function drawHeart(ctx, x, y, size, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-11, -2, -8, -11, -3.5, -11);
  ctx.bezierCurveTo(-1, -11, 0, -8.5, 0, -6.5);
  ctx.bezierCurveTo(0, -8.5, 1, -11, 3.5, -11);
  ctx.bezierCurveTo(8, -11, 11, -2, 0, 7);
  ctx.closePath();
  ctx.fillStyle = filled ? '#f2566e' : 'rgba(90,105,140,0.35)';
  ctx.fill();
  if (filled) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(-3.6, -6.4, 2.2, 1.4, -0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawKey(ctx, x, y, size, color, dark, angle = -0.6) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(-6, 0, 5.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1.5, 0);
  ctx.lineTo(11, 0);
  ctx.moveTo(7, 0);
  ctx.lineTo(7, 5);
  ctx.moveTo(11, 0);
  ctx.lineTo(11, 6.5);
  ctx.stroke();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(-6, 0, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawShard(ctx, x, y, size, t, phase) {
  const squash = Math.abs(Math.cos(t * 2.6 + phase)) * 0.65 + 0.35;
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 3 + phase) * size * 0.12);
  ctx.scale(squash, 1);
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.62, 0);
  ctx.lineTo(0, size);
  ctx.lineTo(-size * 0.62, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -size, 0, size);
  g.addColorStop(0, '#ffe9a8');
  g.addColorStop(0.5, '#f2b544');
  g.addColorStop(1, '#c47b16');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,200,0.9)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(0, size);
  ctx.stroke();
  ctx.restore();
}

// ---------- world ----------

function drawTiles(ctx, s) {
  const f = s.floor, pal = PALETTES[s.level], tile = s.tile;
  for (let y = 0; y < f.th; y++) {
    for (let x = 0; x < f.tw; x++) {
      const px = s.ox + x * tile, py = s.oy + y * tile;
      const explored = s.explored[y * f.tw + x];
      const kind = f.tiles[y * f.tw + x];
      if (kind === TILE.WALL) {
        const v = hash2(x, y, s.level * 7 + 1);
        ctx.fillStyle = explored ? pal.wall : pal.wallDark;
        ctx.fillRect(px, py, tile, tile);
        if (explored) {
          ctx.fillStyle = pal.wallTop;
          ctx.fillRect(px, py, tile, Math.max(2, tile * 0.16));
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.fillRect(px, py + tile - Math.max(2, tile * 0.14), tile, Math.max(2, tile * 0.14));
          ctx.fillStyle = `rgba(255,255,255,${0.03 + v * 0.05})`;
          ctx.fillRect(px + tile * 0.14, py + tile * 0.3, tile * 0.72, tile * 0.42);
          if (v > 0.86) { // a carved rune on the odd block
            ctx.strokeStyle = pal.accent;
            ctx.globalAlpha = 0.5;
            ctx.lineWidth = 1.4;
            const cx = px + tile / 2, cy = py + tile / 2, r = tile * 0.2;
            ctx.beginPath();
            ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy + r); ctx.lineTo(cx - r, cy + r); ctx.closePath();
            ctx.stroke();
            ctx.globalAlpha = 1;
          } else if (v < 0.1) { // moss / damp spots
            ctx.fillStyle = 'rgba(80,200,150,0.16)';
            ctx.beginPath();
            ctx.ellipse(px + tile * (0.25 + v * 4), py + tile * 0.75, tile * 0.2, tile * 0.1, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        const checker = (x + y) % 2 === 0;
        ctx.fillStyle = explored
          ? (checker ? pal.litA : pal.litB)
          : (checker ? pal.floorA : pal.floorB);
        ctx.fillRect(px, py, tile, tile);
        const v = hash2(x, y, 99);
        if (v > 0.8) {
          ctx.fillStyle = 'rgba(255,255,255,0.05)';
          ctx.fillRect(px + tile * v * 0.6, py + tile * 0.3, tile * 0.16, 2);
        }
        if (kind === TILE.DOOR) drawDoor(ctx, s, x, y, px, py);
      }
    }
  }
}

function drawDoor(ctx, s, x, y, px, py) {
  const door = s.floor.doors.get(`${x},${y}`);
  if (!door) return;
  const sig = SIGILS[door.sigil];
  const tile = s.tile;
  const openAmt = door.anim; // 0 shut, 1 fully sunk into the floor
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, tile, tile);
  ctx.clip();
  const sink = openAmt * tile * 0.92;
  ctx.fillStyle = sig.dark;
  ctx.fillRect(px + 1, py + 1 + sink, tile - 2, tile - 2);
  ctx.fillStyle = sig.color;
  const bars = 4;
  for (let i = 0; i < bars; i++) {
    ctx.fillRect(px + tile * (0.14 + i * 0.24), py + tile * 0.08 + sink, tile * 0.1, tile * 0.84);
  }
  ctx.fillRect(px + tile * 0.06, py + tile * 0.44 + sink, tile * 0.88, tile * 0.13);
  // keyhole plate
  ctx.fillStyle = '#10182c';
  ctx.beginPath();
  ctx.arc(px + tile / 2, py + tile / 2 + sink, tile * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = sig.color;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = sig.color;
  ctx.beginPath();
  ctx.arc(px + tile / 2, py + tile / 2 - tile * 0.04 + sink, tile * 0.055, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(px + tile / 2 - tile * 0.03, py + tile / 2 + sink, tile * 0.06, tile * 0.11);
  ctx.restore();
}

function drawVent(ctx, s, vent) {
  const tile = s.tile;
  const cx = s.ox + (vent.x + 0.5) * tile, cy = s.oy + (vent.y + 0.5) * tile;
  const cycle = (s.tGlobal + vent.phase) % 2.4;
  const warn = cycle > 1.1 && cycle <= 1.7;
  const erupt = cycle > 1.7;
  ctx.save();
  ctx.fillStyle = '#0c1222';
  ctx.beginPath();
  ctx.ellipse(cx, cy, tile * 0.36, tile * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = warn || erupt ? '#f2704d' : '#3d4c74';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(160,180,220,0.55)';
  ctx.lineWidth = Math.max(1.4, tile * 0.06);
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(cx - tile * 0.26, cy + i * tile * 0.14);
    ctx.lineTo(cx + tile * 0.26, cy + i * tile * 0.14);
    ctx.stroke();
  }
  if (warn) {
    ctx.fillStyle = `rgba(242,112,77,${0.25 + 0.2 * Math.sin(s.tGlobal * 18)})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, tile * 0.3, tile * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (erupt) {
    const flick = 0.85 + Math.sin(s.tGlobal * 31 + vent.phase * 9) * 0.15;
    const hgt = tile * 1.05 * flick;
    const g = ctx.createLinearGradient(0, cy, 0, cy - hgt);
    g.addColorStop(0, 'rgba(255,214,120,0.95)');
    g.addColorStop(0.45, 'rgba(242,112,77,0.85)');
    g.addColorStop(1, 'rgba(242,112,77,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - tile * 0.3, cy);
    ctx.quadraticCurveTo(cx - tile * 0.1, cy - hgt * 0.6, cx, cy - hgt);
    ctx.quadraticCurveTo(cx + tile * 0.1, cy - hgt * 0.6, cx + tile * 0.3, cy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawExit(ctx, s) {
  const f = s.floor, tile = s.tile;
  const cx = s.ox + (f.exit.x + 0.5) * tile, cy = s.oy + (f.exit.y + 0.5) * tile;
  const open = s.sigilsHeld.filter(Boolean).length >= f.spec.sigils;
  const pulse = 0.5 + 0.5 * Math.sin(s.tGlobal * 2.4);
  ctx.save();
  // beacon of light so the way out is always worth finding
  const beam = ctx.createLinearGradient(0, cy - tile * 2.6, 0, cy);
  beam.addColorStop(0, open ? 'rgba(127,232,200,0)' : 'rgba(140,160,210,0)');
  beam.addColorStop(1, open ? 'rgba(127,232,200,0.30)' : 'rgba(140,160,210,0.16)');
  ctx.fillStyle = beam;
  ctx.fillRect(cx - tile * 0.34, cy - tile * 2.6, tile * 0.68, tile * 2.6);
  // stone arch
  ctx.fillStyle = '#101a30';
  rr(ctx, cx - tile * 0.46, cy - tile * 0.52, tile * 0.92, tile * 1.04, tile * 0.4);
  ctx.fill();
  ctx.strokeStyle = open ? '#7fe8c8' : '#5a6f9e';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // swirling portal
  ctx.save();
  rr(ctx, cx - tile * 0.36, cy - tile * 0.42, tile * 0.72, tile * 0.88, tile * 0.32);
  ctx.clip();
  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, tile * 0.55);
  g.addColorStop(0, open ? '#eafff5' : '#33456e');
  g.addColorStop(0.55, open ? '#39c6a0' : '#1d2947');
  g.addColorStop(1, open ? '#116b68' : '#0c1222');
  ctx.fillStyle = g;
  ctx.fillRect(cx - tile * 0.4, cy - tile * 0.46, tile * 0.8, tile * 0.96);
  ctx.strokeStyle = open ? 'rgba(255,255,255,0.75)' : 'rgba(150,175,225,0.4)';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, tile * (0.12 + i * 0.11), s.tGlobal * (1.6 - i * 0.35) + i * 2.1, s.tGlobal * (1.6 - i * 0.35) + i * 2.1 + 3.6);
    ctx.stroke();
  }
  ctx.restore();
  if (!open) {
    // seal pips: one per sigil still missing
    const missing = f.spec.sigils - s.sigilsHeld.filter(Boolean).length;
    for (let i = 0; i < f.spec.sigils; i++) {
      const px = cx + (i - (f.spec.sigils - 1) / 2) * tile * 0.3;
      ctx.beginPath();
      ctx.arc(px, cy - tile * 0.68, tile * 0.11, 0, Math.PI * 2);
      ctx.fillStyle = i < f.spec.sigils - missing ? SIGILS[i].color : 'rgba(20,30,55,0.9)';
      ctx.fill();
      ctx.strokeStyle = SIGILS[i].color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  // EXIT marker
  const my = Math.max(MAZE.y + 30, cy - tile * (open ? 0.95 : 1.15) + Math.sin(s.tGlobal * 3) * 2);
  ctx.fillStyle = open ? '#7fe8c8' : '#a9bde0';
  ctx.beginPath();
  ctx.moveTo(cx, my + 7); ctx.lineTo(cx - 6, my - 3); ctx.lineTo(cx + 6, my - 3); ctx.closePath();
  ctx.fill();
  text(ctx, open ? 'EXIT — OPEN' : 'EXIT — SEALED', cx, my - 14, {
    font: `800 ${Math.max(11, tile * 0.42)}px ${SANS}`,
    color: open ? '#a8f5dc' : '#c3d2f2', align: 'center',
  });
  ctx.restore();
  void pulse;
}

function drawPlayer(ctx, s) {
  const p = s.player, tile = s.tile;
  const cx = s.ox + p.x * tile, cy = s.oy + p.y * tile;
  const r = tile * 0.52;
  const bob = p.moving ? Math.abs(Math.sin(p.stepPhase)) * tile * 0.07 : Math.sin(s.tGlobal * 2) * 1.2;
  ctx.save();
  if (p.invuln > 0 && Math.floor(s.tGlobal * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.strokeStyle = 'rgba(255,217,138,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.92, r * 0.95, r * 0.38, 0, 0, Math.PI * 2);
  ctx.stroke();
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.92, r * 0.78, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(cx, cy - bob);
  const lean = clamp(p.vx * 0.05, -0.16, 0.16);
  ctx.rotate(lean);
  // cloak
  const sway = Math.sin(p.stepPhase) * r * 0.08 * (p.moving ? 1 : 0.3);
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.05);
  ctx.bezierCurveTo(r * 0.95, -r * 0.7, r * 0.9, r * 0.55, r * 0.72 + sway, r * 0.95);
  ctx.quadraticCurveTo(0, r * 0.72, -r * 0.72 + sway, r * 0.95);
  ctx.bezierCurveTo(-r * 0.9, r * 0.55, -r * 0.95, -r * 0.7, 0, -r * 1.05);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, '#3aa3ad');
  g.addColorStop(1, '#1d5a63');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,240,235,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // hood + face
  ctx.beginPath();
  ctx.arc(0, -r * 0.52, r * 0.52, 0, Math.PI * 2);
  ctx.fillStyle = '#256a72';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(p.faceX * r * 0.08, -r * 0.46, r * 0.36, 0, Math.PI * 2);
  ctx.fillStyle = '#f4c99b';
  ctx.fill();
  // eyes look where you walk
  ctx.fillStyle = '#22304d';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(p.faceX * r * 0.14 + side * r * 0.15, -r * 0.5 + p.faceY * r * 0.07, Math.max(1.6, r * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  // amber scarf
  ctx.fillStyle = '#f2b544';
  rr(ctx, -r * 0.42, -r * 0.18, r * 0.84, r * 0.24, r * 0.12);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(r * 0.3, r * 0.02);
  ctx.lineTo(r * 0.55 + sway * 1.6, r * 0.62);
  ctx.lineTo(r * 0.18, r * 0.5);
  ctx.closePath();
  ctx.fillStyle = '#d99a2b';
  ctx.fill();
  ctx.restore();

  // the lantern, swinging from one hand
  const swing = Math.sin(p.stepPhase * 0.9 + 0.6) * (p.moving ? 0.35 : 0.12);
  const lx = cx + (p.faceX >= 0 ? 1 : -1) * r * 0.95 + Math.sin(swing) * r * 0.4;
  const ly = cy + r * 0.25 - bob + Math.cos(swing) * r * 0.18;
  ctx.save();
  const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, tile * 2.3);
  glow.addColorStop(0, 'rgba(255,196,92,0.5)');
  glow.addColorStop(0.4, 'rgba(255,170,60,0.16)');
  glow.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(lx, ly, tile * 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = '#8a5a12';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + (p.faceX >= 0 ? 1 : -1) * r * 0.55, cy - r * 0.1 - bob);
  ctx.lineTo(lx, ly - r * 0.34);
  ctx.stroke();
  rr(ctx, lx - r * 0.26, ly - r * 0.34, r * 0.52, r * 0.68, 3);
  ctx.fillStyle = '#3a2a10';
  ctx.fill();
  ctx.strokeStyle = '#f2b544';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  const flame = 0.8 + Math.sin(s.tGlobal * 11) * 0.2;
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.ellipse(lx, ly + r * 0.05, r * 0.13 * flame, r * 0.22 * flame, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWraith(ctx, s, w) {
  const tile = s.tile;
  const cx = s.ox + w.x * tile, cy = s.oy + w.y * tile + Math.sin(s.tGlobal * 3 + w.phase) * tile * 0.06;
  const r = tile * 0.54;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 1.05, r * 0.7, r * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createLinearGradient(0, cy - r, 0, cy + r);
  g.addColorStop(0, w.aggro ? 'rgba(214,120,255,0.95)' : 'rgba(150,110,230,0.88)');
  g.addColorStop(1, 'rgba(90,50,170,0.25)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.25, r * 0.78, Math.PI, 0);
  const waves = 4;
  for (let i = 0; i <= waves; i++) {
    const wx = cx + r * 0.78 - (i / waves) * r * 1.56;
    const wy = cy + r * (0.72 + 0.22 * Math.sin(s.tGlobal * 7 + w.phase + i * 1.7));
    ctx.lineTo(wx, wy);
  }
  ctx.closePath();
  ctx.fill();
  // hollow eyes
  const lookX = clamp((s.player.x - w.x) * 0.12, -0.14, 0.14) * r;
  for (const side of [-1, 1]) {
    ctx.fillStyle = w.aggro ? '#ff5d73' : '#e9defc';
    ctx.beginPath();
    ctx.ellipse(cx + side * r * 0.3 + lookX, cy - r * 0.32, r * 0.13, r * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241040';
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.3 + lookX * 1.6, cy - r * 0.3, r * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(36,16,64,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx + lookX, cy + r * 0.08, r * 0.16, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  if (w.aggro) {
    text(ctx, '!', cx, cy - r * 1.45, { font: `900 ${Math.max(14, tile * 0.6)}px ${SANS}`, color: '#ff8fa0', align: 'center' });
  }
  ctx.restore();
}

// ---------- HUD & sidebar ----------

function drawTopBar(ctx, s) {
  panel(ctx, 24, 16, W - 48, 60, 'rgba(10,16,32,0.95)');
  const pal = PALETTES[s.level];
  // lantern mark + title
  drawShard(ctx, 52, 46, 13, s.tGlobal, 0);
  text(ctx, 'LUMENFALL', 74, 38, { font: `800 21px ${SERIF}`, color: '#f5e7c8' });
  text(ctx, `Floor ${s.level + 1} of ${FLOORS.length} · ${s.floor.spec.name}`, 74, 60, {
    font: `600 13px ${SANS}`, color: '#93a8d4',
  });

  let x = 470;
  const chip = (w, draw) => {
    rr(ctx, x, 28, w, 36, 9);
    ctx.fillStyle = 'rgba(28,42,74,0.85)';
    ctx.fill();
    ctx.strokeStyle = '#2e4470';
    ctx.lineWidth = 1;
    ctx.stroke();
    draw(x);
    x += w + 10;
  };
  chip(118, (cx) => {
    for (let i = 0; i < s.maxHearts; i++) drawHeart(ctx, cx + 22 + i * 24, 47, 19, i < s.hearts);
  });
  chip(150, (cx) => {
    for (let i = 0; i < s.floor.spec.sigils; i++) {
      const sig = SIGILS[i];
      const held = s.sigilsHeld[i];
      ctx.save();
      ctx.globalAlpha = held ? 1 : 0.28;
      drawKey(ctx, cx + 26 + i * 34, 46, 26, sig.color, sig.dark);
      ctx.restore();
    }
    text(ctx, 'sigils', cx + 26 + s.floor.spec.sigils * 34, 46, { font: `600 12px ${SANS}`, color: '#93a8d4' });
  });
  chip(128, (cx) => {
    drawShard(ctx, cx + 22, 46, 11, s.tGlobal, 1.3);
    text(ctx, `${s.shardsGot} / ${s.floor.shards.length}`, cx + 40, 46, { font: `700 16px ${SANS}` });
  });
  chip(150, (cx) => {
    text(ctx, 'SCORE', cx + 14, 46, { font: `700 11px ${SANS}`, color: '#93a8d4' });
    text(ctx, s.score.toLocaleString('en-US'), cx + 62, 46, { font: `800 18px ${SANS}`, color: '#ffe1a1' });
  });

  // lantern timer, right end
  const tx = W - 24 - 196;
  const frac = clamp(s.timeLeft / s.floor.spec.time, 0, 1);
  const urgent = s.timeLeft < 30;
  text(ctx, urgent ? 'LANTERN DYING' : 'LANTERN', tx, 34, {
    font: `700 11px ${SANS}`, color: urgent ? '#ff8fa0' : '#93a8d4',
  });
  text(ctx, fmtTime(s.timeLeft), tx + 196, 40, {
    font: `800 26px ${SANS}`, color: urgent ? '#ff8fa0' : '#f5e7c8', align: 'right',
  });
  rr(ctx, tx, 56, 196, 9, 4);
  ctx.fillStyle = 'rgba(40,56,92,0.9)';
  ctx.fill();
  rr(ctx, tx, 56, Math.max(9, 196 * frac), 9, 4);
  ctx.fillStyle = urgent ? '#f2566e' : pal.accent;
  ctx.fill();
}

function drawMinimap(ctx, s, x, y, w, h, big = false) {
  const f = s.floor;
  const mt = Math.min(w / f.tw, h / f.th);
  const ox = x + (w - mt * f.tw) / 2, oy = y + (h - mt * f.th) / 2;
  ctx.fillStyle = '#0a1122';
  rr(ctx, x - 4, y - 4, w + 8, h + 8, 8);
  ctx.fill();
  for (let ty = 0; ty < f.th; ty++) {
    for (let tx = 0; tx < f.tw; tx++) {
      const kind = f.tiles[ty * f.tw + tx];
      const explored = s.explored[ty * f.tw + tx];
      if (!explored) {
        ctx.fillStyle = 'rgba(70,95,145,0.34)';
        ctx.fillRect(ox + tx * mt, oy + ty * mt, Math.ceil(mt), Math.ceil(mt));
        continue;
      }
      ctx.fillStyle = kind === TILE.WALL ? '#3d5791' : kind === TILE.DOOR ? '#8a6a48' : '#7fd8d2';
      if (kind === TILE.FLOOR) ctx.fillStyle = 'rgba(127,216,210,0.55)';
      ctx.fillRect(ox + tx * mt, oy + ty * mt, Math.ceil(mt), Math.ceil(mt));
    }
  }
  const dot = (tx, ty, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (tx + 0.5) * mt, oy + (ty + 0.5) * mt, r, 0, Math.PI * 2);
    ctx.fill();
  };
  if (s.explored[f.exit.y * f.tw + f.exit.x] || big) {
    dot(f.exit.x, f.exit.y, '#7fe8c8', Math.max(3.4, mt * 0.85));
    if (big) text(ctx, 'EXIT', ox + (f.exit.x + 0.5) * mt, oy + f.exit.y * mt - 9, {
      font: `800 12px ${SANS}`, color: '#a8f5dc', align: 'center',
    });
  }
  for (const k of f.keys) {
    if (!k.taken && s.explored[k.y * f.tw + k.x]) {
      dot(k.x, k.y, SIGILS[k.sigil].color, Math.max(3, mt * 0.75));
    }
  }
  for (const wgt of s.wraiths) {
    const tx = Math.floor(wgt.x), ty = Math.floor(wgt.y);
    if (s.explored[ty * f.tw + tx]) dot(tx, ty, '#c792ff', Math.max(2.6, mt * 0.62));
  }
  const px = ox + s.player.x * mt, py = oy + s.player.y * mt;
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(5, mt * 1.1) + Math.sin(s.tGlobal * 4) * 1.6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(px, py, Math.max(3.2, mt * 0.8), 0, Math.PI * 2);
  ctx.fill();
  return { ox, oy, mt };
}

function drawSidebar(ctx, s) {
  panel(ctx, SIDE.x, SIDE.y, SIDE.w, SIDE.h);
  const x = SIDE.x + 18;
  let y = SIDE.y + 24;
  const exploredPct = Math.round((s.exploredCount / s.floor.floorCount) * 100);
  text(ctx, "CARTOGRAPHER'S MAP", x, y, { font: `800 14px ${SANS}`, color: '#f5e7c8' });
  text(ctx, `${exploredPct}% charted`, SIDE.x + SIDE.w - 18, y, {
    font: `700 14px ${SANS}`, color: '#7fd8d2', align: 'right',
  });
  y += 14;
  const mapH = 212;
  drawMinimap(ctx, s, x, y, SIDE.w - 36, mapH);
  y += mapH + 26;

  // objective
  const held = s.sigilsHeld.filter(Boolean).length;
  const need = s.floor.spec.sigils;
  rr(ctx, x, y, SIDE.w - 36, 64, 10);
  ctx.fillStyle = held >= need ? 'rgba(23,80,66,0.85)' : 'rgba(28,42,74,0.85)';
  ctx.fill();
  ctx.strokeStyle = held >= need ? '#39c6a0' : '#2e4470';
  ctx.stroke();
  text(ctx, held >= need ? 'The exit is open — run for the light!' : `Find ${need - held} more sigil${need - held === 1 ? '' : 's'} to unseal the exit`, x + 14, y + 20, {
    font: `700 14.5px ${SANS}`, color: held >= need ? '#a8f5dc' : '#e6efff',
  });
  text(ctx, `Steps ${s.steps} · Explored ${exploredPct}% · Floor time ${fmtTime(s.floorTime)}`, x + 14, y + 43, {
    font: `600 13px ${SANS}`, color: '#93a8d4',
  });
  y += 82;

  // legend
  text(ctx, 'LEGEND', x, y, { font: `800 12px ${SANS}`, color: '#93a8d4' });
  y += 22;
  const rows = [
    () => drawKey(ctx, x + 12, y, 22, SIGILS[0].color, SIGILS[0].dark),
    () => drawShard(ctx, x + 12, y, 9, s.tGlobal, 0.5),
    () => drawHeart(ctx, x + 12, y, 18, true),
  ];
  const labels = [
    'Sigil — unseals exit, opens matching doors',
    'Lumen shard — +50, chains build a combo',
    'Ember heart — restores one heart',
  ];
  rows.forEach((draw, i) => {
    draw();
    text(ctx, labels[i], x + 32, y, { font: `600 13px ${SANS}`, color: '#c3d2f2' });
    y += 26;
  });
  // wraith + vent mini icons
  ctx.fillStyle = 'rgba(150,110,230,0.9)';
  ctx.beginPath();
  ctx.arc(x + 12, y - 2, 8, Math.PI, 0);
  ctx.lineTo(x + 20, y + 8); ctx.lineTo(x + 15, y + 4); ctx.lineTo(x + 10, y + 8);
  ctx.lineTo(x + 5, y + 4); ctx.lineTo(x + 4, y + 8);
  ctx.closePath();
  ctx.fill();
  text(ctx, 'Wraith — hunts you; dash through or flee', x + 32, y, { font: `600 13px ${SANS}`, color: '#c3d2f2' });
  y += 26;
  ctx.fillStyle = '#0c1222';
  ctx.beginPath();
  ctx.ellipse(x + 12, y, 10, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f2704d';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  text(ctx, 'Ember vent — erupts on a rhythm; time it', x + 32, y, { font: `600 13px ${SANS}`, color: '#c3d2f2' });
  y += 38;

  // dash meter + controls
  text(ctx, 'DASH', x, y, { font: `800 12px ${SANS}`, color: '#93a8d4' });
  rr(ctx, x + 52, y - 6, 150, 11, 5);
  ctx.fillStyle = 'rgba(40,56,92,0.9)';
  ctx.fill();
  const dashFrac = 1 - clamp(s.player.dashCd / 1.6, 0, 1);
  rr(ctx, x + 52, y - 6, Math.max(11, 150 * dashFrac), 11, 5);
  ctx.fillStyle = dashFrac >= 1 ? '#7fd8d2' : '#3d7f8c';
  ctx.fill();
  text(ctx, dashFrac >= 1 ? 'ready (Space)' : 'recharging…', x + 212, y, { font: `600 12.5px ${SANS}`, color: '#93a8d4' });
  y += 30;
  text(ctx, 'WASD / arrows move · click a tile to walk there', x, y, { font: `600 12.5px ${SANS}`, color: '#7e93bd' });
  y += 20;
  text(ctx, 'Space dash · M map · P pause · R restart floor', x, y, { font: `600 12.5px ${SANS}`, color: '#7e93bd' });
}

// ---------- overlays ----------

function dim(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(4,7,16,${alpha})`;
  ctx.fillRect(0, 0, W, H);
}

function drawMenu(ctx, s) {
  dim(ctx, 0.55);
  const cx = W / 2;
  panel(ctx, cx - 430, 66, 860, 588, 'rgba(10,16,32,0.96)', '#3d5791');
  drawShard(ctx, cx, 128, 22, s.tGlobal, 0);
  text(ctx, 'LUMENFALL', cx, 182, { font: `800 64px ${SERIF}`, color: '#f5e7c8', align: 'center' });
  text(ctx, 'Six drowned floors. One lantern. Every sigil between you and the light.', cx, 224, {
    font: `italic 600 17px ${SERIF}`, color: '#a9bde0', align: 'center',
  });

  const colX = [cx - 382, cx - 128, cx + 128];
  const cards = [
    { title: 'CHART THE DARK', body: ['Your map fills in as you', 'explore. The exit beacon', 'always shows the way out —', 'but it stays sealed.'] },
    { title: 'GATHER SIGILS', body: ['Each floor hides sigils in', 'its far corners. They open', 'matching doors and, together,', 'unseal the exit portal.'] },
    { title: 'OUTRUN THE DEEP', body: ['Wraiths hunt by scent and', 'ember vents erupt on a beat.', 'Dash through danger — but', 'watch your lantern timer.'] },
  ];
  cards.forEach((card, i) => {
    const x = colX[i];
    rr(ctx, x, 258, 254, 150, 12);
    ctx.fillStyle = 'rgba(28,42,74,0.7)';
    ctx.fill();
    ctx.strokeStyle = '#2e4470';
    ctx.stroke();
    if (i === 0) {
      ctx.fillStyle = '#7fd8d2';
      ctx.beginPath(); ctx.arc(x + 127, 292, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x + 127, 292, 13, 0, Math.PI * 2); ctx.stroke();
    } else if (i === 1) {
      drawKey(ctx, x + 127, 292, 34, SIGILS[0].color, SIGILS[0].dark);
    } else {
      ctx.fillStyle = 'rgba(150,110,230,0.92)';
      ctx.beginPath(); ctx.arc(x + 127, 288, 15, Math.PI, 0);
      ctx.lineTo(x + 142, 308); ctx.lineTo(x + 132, 300); ctx.lineTo(x + 122, 308); ctx.lineTo(x + 114, 300); ctx.lineTo(x + 112, 308);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e9defc';
      ctx.beginPath(); ctx.ellipse(x + 121, 286, 2.6, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + 133, 286, 2.6, 4, 0, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, card.title, x + 127, 330, { font: `800 15px ${SANS}`, color: '#f5e7c8', align: 'center' });
    card.body.forEach((line, j) => {
      text(ctx, line, x + 127, 354 + j * 19, { font: `600 13.5px ${SANS}`, color: '#a9bde0', align: 'center' });
    });
  });

  // the descent ahead
  text(ctx, 'THE DESCENT', cx, 446, { font: `800 12px ${SANS}`, color: '#93a8d4', align: 'center' });
  FLOORS.forEach((f, i) => {
    const x = cx - 352 + i * 141;
    ctx.beginPath();
    ctx.arc(x + 62, 478, 17, 0, Math.PI * 2);
    ctx.fillStyle = PALETTES[i].wall;
    ctx.fill();
    ctx.strokeStyle = PALETTES[i].accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, String(i + 1), x + 62, 479, { font: `800 16px ${SANS}`, color: '#fff', align: 'center' });
    const short = f.name.replace(/^The /, '');
    text(ctx, short.length > 18 ? `${short.slice(0, 17)}…` : short, x + 62, 510, {
      font: `600 11.5px ${SANS}`, color: '#93a8d4', align: 'center',
    });
    if (i < FLOORS.length - 1) {
      ctx.strokeStyle = 'rgba(120,145,195,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 82, 478);
      ctx.lineTo(x + 141 + 42, 478);
      ctx.stroke();
    }
  });

  button(ctx, s, cx - 150, 540, 300, 54, '▶  Begin the descent', 'start', true);
  text(ctx, 'WASD / arrows or click-to-walk · Space dash · M map · P pause · R restart', cx, 622, {
    font: `600 13.5px ${SANS}`, color: '#7e93bd', align: 'center',
  });
}

function statRows(ctx, rows, cx, y) {
  rows.forEach(([label, value], i) => {
    text(ctx, label, cx - 170, y + i * 34, { font: `600 15px ${SANS}`, color: '#93a8d4' });
    text(ctx, value, cx + 170, y + i * 34, { font: `800 16px ${SANS}`, color: '#e6efff', align: 'right' });
  });
  return y + rows.length * 34;
}

function drawClear(ctx, s) {
  dim(ctx, 0.58);
  const cx = W / 2;
  const last = s.level >= FLOORS.length - 1;
  panel(ctx, cx - 300, 128, 600, 464, 'rgba(10,16,32,0.97)', '#39c6a0');
  drawShard(ctx, cx, 182, 20, s.tGlobal, 0.4);
  text(ctx, last ? 'THE LANTERN IS LIT' : 'FLOOR CLEARED', cx, 232, {
    font: `800 40px ${SERIF}`, color: '#a8f5dc', align: 'center',
  });
  text(ctx, last
    ? 'You carried the light through all six floors.'
    : `${s.floor.spec.name} lies behind you. The stairs go down…`, cx, 268, {
    font: `italic 600 15.5px ${SERIF}`, color: '#a9bde0', align: 'center',
  });
  const c = s.lastClear;
  const y = statRows(ctx, [
    ['Floor time', fmtTime(c.floorTime)],
    ['Steps taken', String(c.steps)],
    ['Map charted', `${c.exploredPct}%`],
    ['Shards gathered', `${c.shards} / ${s.floor.shards.length}`],
    ['Lantern bonus', `+${c.bonus.toLocaleString('en-US')}`],
    ['Score', s.score.toLocaleString('en-US')],
  ], cx, 312);
  if (last) {
    button(ctx, s, cx - 150, y + 18, 300, 52, '↻  Descend again', 'again', true);
  } else {
    button(ctx, s, cx - 150, y + 18, 300, 52, `▼  Floor ${s.level + 2}: ${FLOORS[s.level + 1].name.replace(/^The /, '')}`, 'next', true);
  }
  text(ctx, 'Press Enter to continue', cx, y + 92, { font: `600 13px ${SANS}`, color: '#7e93bd', align: 'center' });
}

function drawOver(ctx, s) {
  dim(ctx, 0.66);
  const cx = W / 2;
  panel(ctx, cx - 300, 140, 600, 440, 'rgba(16,10,24,0.97)', '#8a4763');
  text(ctx, 'THE LANTERN GOES OUT', cx, 208, { font: `800 38px ${SERIF}`, color: '#ffb3c0', align: 'center' });
  text(ctx, s.deathCause || 'The deep keeps its secrets a little longer.', cx, 246, {
    font: `italic 600 15.5px ${SERIF}`, color: '#c3a9d4', align: 'center',
  });
  const y = statRows(ctx, [
    ['Reached', `Floor ${s.level + 1} — ${s.floor.spec.name}`],
    ['Run time', fmtTime(s.elapsed)],
    ['Steps taken', String(s.totalSteps)],
    ['Shards gathered', String(s.totalShards)],
    ['Score', s.score.toLocaleString('en-US')],
  ], cx, 296);
  button(ctx, s, cx - 262, y + 22, 252, 52, '↻  Retry this floor', 'retry', true);
  button(ctx, s, cx + 10, y + 22, 252, 52, 'New descent', 'again');
  text(ctx, 'R retries the floor · Enter starts a new descent', cx, y + 96, {
    font: `600 13px ${SANS}`, color: '#7e93bd', align: 'center',
  });
}

function drawMapOverlay(ctx, s) {
  dim(ctx, 0.72);
  const cx = W / 2;
  panel(ctx, cx - 470, 52, 940, 616, 'rgba(10,16,32,0.97)', '#3d5791');
  const exploredPct = Math.round((s.exploredCount / s.floor.floorCount) * 100);
  text(ctx, "CARTOGRAPHER'S MAP", cx - 430, 92, { font: `800 26px ${SERIF}`, color: '#f5e7c8' });
  text(ctx, `Floor ${s.level + 1} · ${s.floor.spec.name} · ${exploredPct}% charted`, cx - 430, 122, {
    font: `600 14.5px ${SANS}`, color: '#93a8d4',
  });
  drawMinimap(ctx, s, cx - 430, 146, 600, 440, true);
  const sx = cx + 205;
  let y = 170;
  const held = s.sigilsHeld.filter(Boolean).length;
  const rows = [
    ['Lantern', fmtTime(s.timeLeft)],
    ['Floor time', fmtTime(s.floorTime)],
    ['Steps', String(s.steps)],
    ['Shards', `${s.shardsGot} / ${s.floor.shards.length}`],
    ['Sigils', `${held} / ${s.floor.spec.sigils}`],
    ['Hearts', `${s.hearts} / ${s.maxHearts}`],
    ['Score', s.score.toLocaleString('en-US')],
  ];
  rows.forEach(([label, value]) => {
    text(ctx, label, sx, y, { font: `600 14.5px ${SANS}`, color: '#93a8d4' });
    text(ctx, value, sx + 215, y, { font: `800 15.5px ${SANS}`, align: 'right' });
    y += 36;
  });
  y += 8;
  text(ctx, 'Bright tiles are charted; the', sx, y, { font: `600 13.5px ${SANS}`, color: '#a9bde0' });
  text(ctx, 'dark is still unknown. Coloured', sx, y + 21, { font: `600 13.5px ${SANS}`, color: '#a9bde0' });
  text(ctx, 'dots mark sigils, violet dots', sx, y + 42, { font: `600 13.5px ${SANS}`, color: '#a9bde0' });
  text(ctx, 'are wraiths you have seen.', sx, y + 63, { font: `600 13.5px ${SANS}`, color: '#a9bde0' });
  button(ctx, s, sx, y + 96, 215, 48, 'Back to the maze', 'close-map', true);
  text(ctx, 'M or Esc closes the map', cx, 636, { font: `600 13px ${SANS}`, color: '#7e93bd', align: 'center' });
}

function drawPaused(ctx, s) {
  dim(ctx, 0.6);
  const cx = W / 2;
  panel(ctx, cx - 240, 210, 480, 300, 'rgba(10,16,32,0.97)', '#3d5791');
  text(ctx, 'PAUSED', cx, 272, { font: `800 40px ${SERIF}`, color: '#f5e7c8', align: 'center' });
  text(ctx, 'The lantern waits with you.', cx, 310, { font: `italic 600 15px ${SERIF}`, color: '#a9bde0', align: 'center' });
  button(ctx, s, cx - 140, 340, 280, 50, '▶  Resume', 'resume', true);
  button(ctx, s, cx - 140, 404, 280, 50, '↻  Restart floor', 'retry');
}

// ---------- frame ----------

export function draw(ctx, s) {
  s.buttons = [];
  // backdrop
  const bg = ctx.createRadialGradient(W / 2, H * 0.42, 120, W / 2, H / 2, 900);
  bg.addColorStop(0, '#101c36');
  bg.addColorStop(1, '#05080f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    const x = hash2(i, 3) * W, y = hash2(i, 7) * H;
    ctx.fillStyle = `rgba(170,200,255,${0.05 + 0.1 * Math.abs(Math.sin(s.tGlobal * 0.7 + i))})`;
    ctx.fillRect(x, y, 2, 2);
  }

  drawTopBar(ctx, s);

  // maze panel
  panel(ctx, MAZE.x, MAZE.y, MAZE.w, MAZE.h, 'rgba(8,13,26,0.96)', '#2a3c63');
  ctx.save();
  rr(ctx, MAZE.x + 3, MAZE.y + 3, MAZE.w - 6, MAZE.h - 6, 10);
  ctx.clip();
  if (s.shake > 0) {
    const m = s.shake * 7;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  drawTiles(ctx, s);

  const tile = s.tile;
  ctx.strokeStyle = PALETTES[s.level].accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  ctx.strokeRect(s.ox - 3, s.oy - 3, s.floor.tw * tile + 6, s.floor.th * tile + 6);
  ctx.globalAlpha = 1;
  for (const vent of s.floor.vents) drawVent(ctx, s, vent);
  for (const shard of s.floor.shards) {
    if (shard.taken) continue;
    const cx = s.ox + (shard.x + 0.5) * tile, cy = s.oy + (shard.y + 0.5) * tile;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, tile * 0.8);
    g.addColorStop(0, 'rgba(255,196,92,0.35)');
    g.addColorStop(1, 'rgba(255,196,92,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, tile * 0.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    drawShard(ctx, cx, cy, tile * 0.3, s.tGlobal, shard.phase);
  }
  for (const heart of s.floor.hearts) {
    if (heart.taken) continue;
    const cx = s.ox + (heart.x + 0.5) * tile, cy = s.oy + (heart.y + 0.5) * tile;
    const beat = 1 + Math.sin(s.tGlobal * 4) * 0.1;
    drawHeart(ctx, cx, cy + Math.sin(s.tGlobal * 2.4) * 2, tile * 0.72 * beat, true);
  }
  for (const key of s.floor.keys) {
    if (key.taken) continue;
    const sig = SIGILS[key.sigil];
    const cx = s.ox + (key.x + 0.5) * tile, cy = s.oy + (key.y + 0.5) * tile;
    ctx.save();
    const beam = ctx.createLinearGradient(0, cy - tile * 2.2, 0, cy);
    beam.addColorStop(0, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = sig.color;
    ctx.fillRect(cx - 2, cy - tile * 2.2, 4, tile * 2.2);
    ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, tile * 1.05);
    g.addColorStop(0, 'rgba(255,255,255,0.4)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, tile * 1.05, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    drawKey(ctx, cx, cy + Math.sin(s.tGlobal * 2.8 + key.sigil) * 3, tile * 1.05, sig.color, sig.dark, -0.6 + Math.sin(s.tGlobal * 1.8) * 0.14);
    text(ctx, sig.name.split(' ')[0].toUpperCase(), cx, cy + tile * 0.62, {
      font: `800 ${Math.max(10, tile * 0.36)}px ${SANS}`, color: sig.color, align: 'center',
    });
  }

  drawExit(ctx, s);

  // click-to-walk waypoint
  if (s.waypoint) {
    const cx = s.ox + (s.waypoint.x + 0.5) * tile, cy = s.oy + (s.waypoint.y + 0.5) * tile;
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, tile * 0.34 + Math.sin(s.tGlobal * 6) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
  }

  for (const w of s.wraiths) drawWraith(ctx, s, w);
  drawPlayer(ctx, s);

  // particles + floaters
  for (const p of s.particles) {
    ctx.save();
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(s.ox + p.x * tile, s.oy + p.y * tile, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const fl of s.floaters) {
    text(ctx, fl.text, s.ox + fl.x * tile, s.oy + fl.y * tile, {
      font: `800 16px ${SANS}`, color: fl.color, align: 'center', alpha: clamp(fl.life, 0, 1),
    });
  }

  // darkness closing in away from the lantern
  const pcx = s.ox + s.player.x * tile, pcy = s.oy + s.player.y * tile;
  const dark = ctx.createRadialGradient(pcx, pcy, tile * 4.2, pcx, pcy, tile * 15);
  dark.addColorStop(0, 'rgba(3,5,12,0)');
  dark.addColorStop(1, 'rgba(3,5,12,0.30)');
  ctx.fillStyle = dark;
  ctx.fillRect(MAZE.x, MAZE.y, MAZE.w, MAZE.h);
  if (s.hurtFlash > 0) {
    ctx.fillStyle = `rgba(242,86,110,${s.hurtFlash * 0.22})`;
    ctx.fillRect(MAZE.x, MAZE.y, MAZE.w, MAZE.h);
  }
  ctx.restore();

  drawSidebar(ctx, s);

  // toast messages over the maze
  s.messages.forEach((m, i) => {
    const alpha = clamp(m.t / 0.5, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `700 16px ${SANS}`;
    const wdt = ctx.measureText(m.text).width + 36;
    const x = MAZE.x + (MAZE.w - wdt) / 2, y = MAZE.y + MAZE.h - 58 - i * 44;
    rr(ctx, x, y, wdt, 36, 18);
    ctx.fillStyle = 'rgba(10,16,32,0.92)';
    ctx.fill();
    ctx.strokeStyle = m.color || '#3d5791';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, m.text, MAZE.x + MAZE.w / 2, y + 19, { font: `700 16px ${SANS}`, color: '#e6efff', align: 'center' });
    ctx.restore();
  });

  if (s.mode === 'menu') drawMenu(ctx, s);
  else if (s.mode === 'clear' || s.mode === 'victory') drawClear(ctx, s);
  else if (s.mode === 'over') drawOver(ctx, s);
  else if (s.mode === 'map') drawMapOverlay(ctx, s);
  else if (s.mode === 'paused') drawPaused(ctx, s);
}
