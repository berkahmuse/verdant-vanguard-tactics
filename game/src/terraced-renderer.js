// Verdant Vanguard — the dawn-terrace renderer: flooded paddies, bamboo
// cover, elevation faces, mist, falling leaves and hand-drawn unit figures.

import { CLASSES, GRID_H, GRID_W } from "./world-data.js";
import { elevationAt, terrainAt, unitById } from "./battle-engine.js";

export const VIEW = { w: 1280, h: 800, tile: 66, ox: 28, oy: 96, panelX: 844 };
export const tileCenter = (x, y) => ({
  x: VIEW.ox + x * VIEW.tile + VIEW.tile / 2,
  y: VIEW.oy + y * VIEW.tile + VIEW.tile / 2,
});

const hash = (x, y, n) => {
  let h = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453;
  return h - Math.floor(h);
};

export function drawBackdrop(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  sky.addColorStop(0, "#2b3a67"); sky.addColorStop(0.35, "#7a5a7e");
  sky.addColorStop(0.62, "#e08a5a"); sky.addColorStop(1, "#f7c873");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const sun = ctx.createRadialGradient(1080, 120, 10, 1080, 120, 340);
  sun.addColorStop(0, "rgba(255,236,180,0.95)"); sun.addColorStop(0.25, "rgba(255,190,110,0.45)");
  sun.addColorStop(1, "rgba(255,170,90,0)");
  ctx.fillStyle = sun; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = "#ffe9b0";
  ctx.beginPath(); ctx.arc(1080, 118, 34, 0, Math.PI * 2); ctx.fill();
  // Layered mountain ridges behind the terraces.
  const ridge = (base, amp, color, seed) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, VIEW.h);
    for (let x = 0; x <= VIEW.w; x += 40) {
      const y = base - Math.abs(Math.sin(x * 0.004 + seed)) * amp - hash(x, seed, 1) * 26;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(VIEW.w, VIEW.h); ctx.closePath(); ctx.fill();
  };
  ridge(300, 150, "rgba(58,64,104,0.55)", 2);
  ridge(430, 130, "rgba(47,74,82,0.6)", 5);
  ridge(620, 110, "rgba(38,66,58,0.75)", 9);
  // Drifting mist bands.
  for (let i = 0; i < 5; i++) {
    const y = 180 + i * 130 + Math.sin(time * 0.0002 + i) * 8;
    const x = ((time * 0.008 * (i % 2 ? 1 : -1) + i * 340) % 1600) - 200;
    const mist = ctx.createRadialGradient(x, y, 10, x, y, 320);
    mist.addColorStop(0, "rgba(255,240,220,0.16)"); mist.addColorStop(1, "rgba(255,240,220,0)");
    ctx.fillStyle = mist;
    ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.22); ctx.translate(-x, -y);
    ctx.beginPath(); ctx.arc(x, y, 320, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
}

const TILE_COLORS = {
  ".": ["#7fae56", "#6d9c49"], "~": ["#7fc4c9", "#5fa8b5"], "b": ["#5d8f4e", "#4c7a40"],
  "#": ["#8a8d84", "#6f7268"], "=": ["#b08954", "#97703f"], "r": ["#4f93b8", "#3d7ea6"],
  "s": ["#cbb98a", "#b3a06e"], "f": ["#69955a", "#557f49"],
};

function drawTile(ctx, state, x, y, time) {
  const t = VIEW.tile, px = VIEW.ox + x * t, py = VIEW.oy + y * t;
  const elev = elevationAt(state, x, y);
  const lift = elev * 7;
  const kind = state.map.terrain[y][x];
  const [light, dark] = TILE_COLORS[kind];
  // Terrace retaining wall on the south face sells the elevation.
  if (lift > 0) {
    ctx.fillStyle = "#6b5136";
    ctx.fillRect(px + 1, py + t - lift, t - 2, lift);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 4 + i * 16, py + t - lift + 2, 9, 2);
  }
  const g = ctx.createLinearGradient(px, py - lift, px + t, py + t - lift);
  g.addColorStop(0, light); g.addColorStop(1, dark);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(px + 1, py + 1 - lift, t - 2, t - 2, 7); ctx.fill();
  ctx.strokeStyle = "rgba(46,64,38,0.35)"; ctx.lineWidth = 1; ctx.stroke();
  const top = py - lift;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(px + 1, top + 1, t - 2, t - 2, 7); ctx.clip();
  if (kind === "~" || kind === "r") {
    ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const wy = top + 14 + i * 20 + Math.sin(time * 0.002 + x + i) * 2;
      ctx.beginPath();
      for (let wx = px + 6; wx < px + t - 6; wx += 8)
        ctx.lineTo(wx, wy + Math.sin(wx * 0.3 + time * 0.003) * 1.6);
      ctx.stroke();
    }
    if (kind === "~") { // rice sprouts in neat rows
      ctx.strokeStyle = "#3f7d3a"; ctx.lineWidth = 1.8;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
        const sx = px + 11 + c * 15, sy = top + 16 + r * 18;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 3, sy - 7);
        ctx.moveTo(sx, sy); ctx.lineTo(sx + 3, sy - 8); ctx.stroke();
      }
    }
  } else if (kind === "b") {
    for (let i = 0; i < 5; i++) {
      const bx = px + 9 + hash(x, y, i) * (t - 18), bh = 34 + hash(y, x, i) * 22;
      ctx.strokeStyle = i % 2 ? "#3e7a3c" : "#4c8f46"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(bx, top + t - 6); ctx.lineTo(bx + (hash(i, x, y) - 0.5) * 6, top + t - 6 - bh); ctx.stroke();
      ctx.strokeStyle = "rgba(220,245,200,0.55)"; ctx.lineWidth = 1.4;
      for (let s = 1; s < 4; s++) {
        const sy = top + t - 6 - (bh / 4) * s;
        ctx.beginPath(); ctx.moveTo(bx - 2.4, sy); ctx.lineTo(bx + 2.4, sy); ctx.stroke();
      }
      ctx.fillStyle = "rgba(90,160,80,0.85)";
      ctx.beginPath(); ctx.ellipse(bx + 5, top + t - 8 - bh, 8, 3.4, -0.6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === "#") {
    ctx.fillStyle = "#7d8078";
    ctx.beginPath();
    ctx.moveTo(px + 10, top + t - 10); ctx.lineTo(px + 18, top + 22); ctx.lineTo(px + 34, top + 12);
    ctx.lineTo(px + 52, top + 24); ctx.lineTo(px + 56, top + t - 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.beginPath(); ctx.moveTo(px + 18, top + 22); ctx.lineTo(px + 34, top + 12);
    ctx.lineTo(px + 40, top + 30); ctx.lineTo(px + 26, top + 38); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(90,140,70,0.8)";
    ctx.beginPath(); ctx.ellipse(px + 44, top + 20, 9, 4, 0.4, 0, Math.PI * 2); ctx.fill();
  } else if (kind === "=") {
    ctx.fillStyle = "#a67c4a";
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 3, top + 5 + i * 15, t - 6, 11);
    ctx.strokeStyle = "rgba(80,55,25,0.6)"; ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(px + 3, top + 10 + i * 15); ctx.lineTo(px + t - 3, top + 10 + i * 15); ctx.stroke(); }
    ctx.fillStyle = "#6e4f2a";
    ctx.fillRect(px + 5, top + 2, 5, t - 4); ctx.fillRect(px + t - 10, top + 2, 5, t - 4);
  } else if (kind === "s") {
    // Vermilion torii over a stone plinth.
    ctx.fillStyle = "#9a8f74"; ctx.fillRect(px + 12, top + t - 14, t - 24, 8);
    ctx.fillStyle = "#c0392b";
    ctx.fillRect(px + 14, top + 18, 6, t - 30); ctx.fillRect(px + t - 20, top + 18, 6, t - 30);
    ctx.beginPath(); ctx.moveTo(px + 6, top + 16); ctx.quadraticCurveTo(px + t / 2, top + 6, px + t - 6, top + 16);
    ctx.lineTo(px + t - 6, top + 22); ctx.quadraticCurveTo(px + t / 2, top + 13, px + 6, top + 22); ctx.closePath(); ctx.fill();
    ctx.fillRect(px + 12, top + 28, t - 24, 4);
    const glow = ctx.createRadialGradient(px + t / 2, top + t / 2, 2, px + t / 2, top + t / 2, 34);
    glow.addColorStop(0, "rgba(255,220,130,0.5)"); glow.addColorStop(1, "rgba(255,220,130,0)");
    ctx.fillStyle = glow; ctx.fillRect(px, top, t, t);
  } else {
    // Grass blades and dawn dew speckles.
    ctx.strokeStyle = "rgba(52,96,44,0.55)"; ctx.lineWidth = 1.3;
    for (let i = 0; i < 9; i++) {
      const gx = px + 6 + hash(x, y, i) * (t - 12), gy = top + 10 + hash(y, x, i + 9) * (t - 16);
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + 2, gy - 5, gx + 4, gy - 7); ctx.stroke();
    }
    if (kind === "f") {
      ctx.fillStyle = "#4a5d3a"; ctx.fillRect(px + t / 2 - 3, top + 30, 6, 26);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ["#3c6e46", "#478052", "#548f5c"][i];
        ctx.beginPath();
        ctx.moveTo(px + t / 2 - 22 + i * 5, top + 38 - i * 12);
        ctx.lineTo(px + t / 2 + 22 - i * 5, top + 38 - i * 12);
        ctx.lineTo(px + t / 2, top + 12 - i * 9); ctx.closePath(); ctx.fill();
      }
    }
  }
  ctx.restore();
  if (elev > 0) { // height pips in the corner
    ctx.fillStyle = "rgba(255,246,220,0.9)";
    for (let i = 0; i < elev; i++) {
      ctx.beginPath(); ctx.arc(px + 9 + i * 8, top + 9, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export function drawUnitFigure(ctx, unit, cx, cy, s = 1, time = 0) {
  const c = CLASSES[unit.cls];
  const bob = Math.sin(time * 0.004 + unit.id * 1.7) * 1.4 * s;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(s, s);
  if (unit.cls === "wolf") {
    ctx.fillStyle = "rgba(30,30,30,0.3)";
    ctx.beginPath(); ctx.ellipse(0, 17, 19, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c.robe;
    ctx.beginPath(); ctx.ellipse(0, 4, 19, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-16, 0); ctx.quadraticCurveTo(-27, -8, -24, 4);
    ctx.quadraticCurveTo(-19, 8, -15, 6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(17, -4, 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(12, -10); ctx.lineTo(14, -18); ctx.lineTo(18, -11); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(19, -11); ctx.lineTo(22, -18); ctx.lineTo(24, -10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#d8dce2";
    ctx.beginPath(); ctx.moveTo(23, -2); ctx.lineTo(29, 1); ctx.lineTo(23, 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#c0392b"; ctx.fillRect(9, -8, 6, 12);
    ctx.fillStyle = "#1a1a1a"; ctx.beginPath(); ctx.arc(19, -6, 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = c.trim; ctx.lineWidth = 4; ctx.lineCap = "round";
    for (const lx of [-11, -4, 8, 14]) { ctx.beginPath(); ctx.moveTo(lx, 10); ctx.lineTo(lx, 17); ctx.stroke(); }
    ctx.restore();
    return;
  }
  ctx.fillStyle = "rgba(30,40,25,0.32)";
  ctx.beginPath(); ctx.ellipse(0, 20, 15, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  // Robe with a flared hem and team sash.
  const robe = ctx.createLinearGradient(0, -8, 0, 20);
  robe.addColorStop(0, c.robe); robe.addColorStop(1, shade(c.robe, -34));
  ctx.fillStyle = robe;
  ctx.beginPath();
  ctx.moveTo(-7, -8); ctx.quadraticCurveTo(-13, 8, -15, 19); ctx.lineTo(15, 19);
  ctx.quadraticCurveTo(13, 8, 7, -8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = c.trim; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-7, -8); ctx.lineTo(0, 2); ctx.lineTo(7, -8); ctx.stroke();
  ctx.fillStyle = unit.team === "player" ? "#f2c14e" : "#8e2f38";
  ctx.fillRect(-9.5, 4, 19, 4.4);
  // Head, hair and class headgear.
  ctx.fillStyle = c.skin;
  ctx.beginPath(); ctx.arc(0, -15, 8.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = c.hair;
  if (unit.cls === "monk") {
    ctx.fillStyle = "#e8b84b";
    ctx.beginPath(); ctx.ellipse(0, -20, 15, 4.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-8, -20); ctx.quadraticCurveTo(0, -31, 8, -20); ctx.closePath(); ctx.fill();
  } else if (unit.cls === "onmyoji") {
    ctx.beginPath(); ctx.arc(0, -19, 8.8, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2c2137"; ctx.fillRect(-4.5, -31, 9, 11);
    ctx.fillStyle = "#8e44ad"; ctx.fillRect(-4.5, -22, 9, 2.6);
  } else if (unit.cls === "ronin" || unit.cls === "archer") {
    ctx.beginPath(); ctx.arc(0, -17.5, 8.8, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.strokeStyle = c.hair; ctx.lineWidth = 3.4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(5, -23); ctx.quadraticCurveTo(13, -18, 12, -8); ctx.stroke();
    ctx.fillStyle = unit.cls === "ronin" ? "#d64545" : "#a8d08d";
    ctx.fillRect(-8.6, -20.5, 17.2, 3);
  } else {
    ctx.beginPath(); ctx.arc(0, -17.5, 8.8, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    if (unit.team === "enemy") { ctx.fillStyle = "#8e2f38"; ctx.fillRect(-8.6, -20.5, 17.2, 3.2); }
  }
  ctx.fillStyle = "#26221e";
  ctx.beginPath(); ctx.arc(-3, -14.6, 1.25, 0, Math.PI * 2); ctx.arc(3, -14.6, 1.25, 0, Math.PI * 2); ctx.fill();
  // Weapons: the silhouette tells the class at a glance.
  ctx.lineCap = "round";
  if (unit.cls === "spearman" || unit.cls === "raider") {
    ctx.strokeStyle = "#7a5230"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(11, 16); ctx.lineTo(17, -26); ctx.stroke();
    ctx.fillStyle = "#dfe6ec";
    ctx.beginPath(); ctx.moveTo(17, -34); ctx.lineTo(20.5, -24); ctx.lineTo(14, -24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#c0392b";
    ctx.beginPath(); ctx.moveTo(16, -23); ctx.lineTo(10, -16); ctx.lineTo(17, -15); ctx.closePath(); ctx.fill();
  } else if (unit.cls === "archer" || unit.cls === "bowman") {
    ctx.strokeStyle = "#6e4525"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(13, -6, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = "rgba(245,240,225,0.9)"; ctx.lineWidth = 1.2;
    const bx = 13 + Math.cos(1.25) * 17, by = Math.sin(1.25) * 17;
    ctx.beginPath(); ctx.moveTo(bx, -6 - by); ctx.lineTo(bx, -6 + by); ctx.stroke();
    ctx.strokeStyle = "#8a5a33"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-8, 12); ctx.lineTo(-13, -6); ctx.stroke();
  } else if (unit.cls === "monk") {
    ctx.strokeStyle = "#8a5a33"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(12, 18); ctx.lineTo(14, -22); ctx.stroke();
    ctx.strokeStyle = "#e8b84b"; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(14, -26, 5.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#e8b84b";
    for (const a of [0.4, 1.6, 2.8, 4.2, 5.4]) {
      ctx.beginPath(); ctx.arc(14 + Math.cos(a) * 5.5, -26 + Math.sin(a) * 5.5, 1.7, 0, Math.PI * 2); ctx.fill();
    }
  } else if (unit.cls === "ronin") {
    ctx.strokeStyle = "#dfe6ec"; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(9, 8); ctx.lineTo(24, -14); ctx.stroke();
    ctx.strokeStyle = "#2c2c34"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(4, 13); ctx.lineTo(10, 7); ctx.stroke();
    ctx.fillStyle = "#c9a227"; ctx.beginPath(); ctx.arc(10, 7, 3, 0, Math.PI * 2); ctx.fill();
  } else if (unit.cls === "onmyoji" || unit.cls === "hexer") {
    ctx.fillStyle = unit.cls === "onmyoji" ? "#f5efe0" : "#cfd8dc";
    ctx.save(); ctx.translate(14, -8); ctx.rotate(0.5);
    ctx.fillRect(-3.4, -13, 6.8, 17);
    ctx.fillStyle = unit.cls === "onmyoji" ? "#8e44ad" : "#58c7b8";
    ctx.font = "bold 8px serif"; ctx.textAlign = "center"; ctx.fillText("✦", 0, -3);
    ctx.restore();
    const orb = ctx.createRadialGradient(15, -24, 1, 15, -24, 9);
    orb.addColorStop(0, "rgba(255,240,200,0.95)"); orb.addColorStop(1, "rgba(160,110,255,0)");
    ctx.fillStyle = orb; ctx.beginPath(); ctx.arc(15, -24, 9, 0, Math.PI * 2); ctx.fill();
  } else if (unit.cls === "brute") {
    ctx.strokeStyle = "#5d4028"; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(12, 14); ctx.lineTo(19, -16); ctx.stroke();
    ctx.fillStyle = "#9aa1a8";
    ctx.beginPath(); ctx.moveTo(19, -16); ctx.lineTo(30, -22); ctx.lineTo(29, -8); ctx.lineTo(20, -6); ctx.closePath(); ctx.fill();
  }
  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(0, -4, 19, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

export function drawBoard(ctx, state, ui, time) {
  const t = VIEW.tile;
  ctx.save();
  if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  ctx.fillStyle = "rgba(24,34,30,0.55)";
  ctx.beginPath(); ctx.roundRect(VIEW.ox - 10, VIEW.oy - 12, GRID_W * t + 20, GRID_H * t + 24, 16); ctx.fill();
  ctx.strokeStyle = "rgba(242,193,78,0.5)"; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) drawTile(ctx, state, x, y, time);

  // Range overlays must read at a glance over green grass AND blue paddy,
  // so each kind gets a deep fill, a near-white outline and a centre mark:
  // a white pip for "can move here", a diamond for "can strike here".
  const paint = (tiles, fill, stroke, marker) => {
    for (const tile of tiles) {
      const lift = elevationAt(state, tile.x, tile.y) * 7;
      const px = VIEW.ox + tile.x * t, py = VIEW.oy + tile.y * t - lift;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(px + 2, py + 2, t - 4, t - 4, 8);
      ctx.fill();
      ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = "rgba(18,32,54,0.55)"; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(px + 5.5, py + 5.5, t - 11, t - 11, 6);
      ctx.stroke();
      const cx = px + t / 2, cy = py + t / 2;
      if (marker === "pip") {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#0b4fa8"; ctx.lineWidth = 2.4; ctx.stroke();
      } else if (marker === "diamond") {
        ctx.fillStyle = "#fff1e8";
        ctx.beginPath();
        ctx.moveTo(cx, cy - 8); ctx.lineTo(cx + 6.5, cy); ctx.lineTo(cx, cy + 8); ctx.lineTo(cx - 6.5, cy);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#8e1f16"; ctx.lineWidth = 2.2; ctx.stroke();
      }
    }
  };
  if (ui.moveTiles) paint(ui.moveTiles, "rgba(26,110,255,0.52)", "rgba(225,242,255,0.98)", "pip");
  if (ui.attackTiles) paint(ui.attackTiles, "rgba(230,45,35,0.42)", "rgba(255,205,190,0.98)", "diamond");
  if (ui.abilityTiles) paint(ui.abilityTiles, "rgba(150,80,255,0.55)", "rgba(235,220,255,0.98)", "diamond");
  if (ui.path && ui.path.length > 1) {
    ctx.strokeStyle = "rgba(255,240,190,0.95)"; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.setLineDash([1, 9]); ctx.beginPath();
    ui.path.forEach((p, i) => {
      const c = tileCenter(p.x, p.y);
      const y = c.y - elevationAt(state, p.x, p.y) * 7;
      if (i === 0) ctx.moveTo(c.x, y); else ctx.lineTo(c.x, y);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }
  // Enemy intent telegraphs: dashed intent lines and a mark over the target.
  if (ui.showIntents && state.phase === "player") {
    for (const intent of state.intents) {
      const enemy = unitById(state, intent.enemyId);
      const target = intent.targetId ? unitById(state, intent.targetId) : null;
      if (!enemy || enemy.dead) continue;
      const from = tileCenter(enemy.x, enemy.y);
      const dest = tileCenter(intent.x, intent.y);
      ctx.strokeStyle = "rgba(255,90,80,0.4)"; ctx.lineWidth = 2; ctx.setLineDash([5, 6]);
      ctx.beginPath(); ctx.moveTo(from.x, from.y - 10); ctx.lineTo(dest.x, dest.y - 10); ctx.stroke();
      ctx.setLineDash([]);
      if (target && !target.dead) {
        const c = tileCenter(target.x, target.y);
        const pulse = 1 + Math.sin(time * 0.006) * 0.12;
        ctx.save(); ctx.translate(c.x, c.y - 52); ctx.scale(pulse, pulse);
        ctx.fillStyle = "#c0392b";
        ctx.beginPath(); ctx.moveTo(0, 9); ctx.lineTo(-8, -6); ctx.lineTo(8, -6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.font = "bold 11px Georgia, serif"; ctx.textAlign = "center";
        ctx.fillText("!", 0, 3);
        ctx.restore();
      }
    }
  }
  // Cursor.
  if (ui.cursor && state.phase === "player" && !state.result) {
    const lift = elevationAt(state, ui.cursor.x, ui.cursor.y) * 7;
    ctx.strokeStyle = "#ffe9a8"; ctx.lineWidth = 3;
    const px = VIEW.ox + ui.cursor.x * t + 2, py = VIEW.oy + ui.cursor.y * t + 2 - lift;
    for (const [cx, cy, dx, dy] of [[px, py, 1, 1], [px + t - 4, py, -1, 1], [px, py + t - 4, 1, -1], [px + t - 4, py + t - 4, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx + dx * 14, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * 14); ctx.stroke();
    }
  }
  const sorted = [...state.units].filter((u) => !u.dead).sort((a, b) => a.py - b.py);
  for (const unit of sorted) {
    const c = tileCenter(unit.px, unit.py);
    const lift = elevationAt(state, Math.round(unit.px), Math.round(unit.py)) * 7;
    if (state.selectedId === unit.id) {
      const pulse = 24 + Math.sin(time * 0.008) * 3;
      ctx.strokeStyle = "#ffe9a8"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(c.x, c.y + 18 - lift, pulse, pulse * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.save();
    if (unit.acted && unit.team === "player") ctx.globalAlpha = 0.55;
    drawUnitFigure(ctx, unit, c.x + unit.lungeX, c.y - 6 - lift + unit.lungeY, 1.12, time);
    ctx.restore();
    // HP bar with team colour.
    const bw = 44, bx = c.x - bw / 2, by = c.y + 24 - lift;
    ctx.fillStyle = "rgba(20,24,20,0.72)";
    ctx.beginPath(); ctx.roundRect(bx - 1, by - 1, bw + 2, 8, 4); ctx.fill();
    const frac = unit.hp / unit.maxHp;
    ctx.fillStyle = unit.team === "player" ? (frac > 0.35 ? "#58c96b" : "#e8b84b") : "#e05252";
    ctx.beginPath(); ctx.roundRect(bx, by, bw * frac, 6, 3); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "bold 10px Georgia, serif"; ctx.textAlign = "center";
    ctx.fillText(`${unit.hp}`, c.x, by + 6);
  }
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.font = `bold ${f.size}px Georgia, serif`; ctx.textAlign = "center";
    ctx.strokeStyle = "rgba(30,20,10,0.8)"; ctx.lineWidth = 4;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

export function spawnBurst(state, x, y, color, count = 16, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random() * 0.7) * speed;
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      life: 0.7 + Math.random() * 0.5, size: 2 + Math.random() * 3.4, color,
    });
  }
}
