// Verdant Vanguard — game flow: input, animation, enemy phase, synthesized
// sound and the screenshot staging. Rules live in battle-engine.js.

import { CLASSES, GRID_H, GRID_W } from "./world-data.js";
import {
  attackTilesFrom, canAttack, checkResult, computeIntents, createBattle,
  forecast, living, manhattan, planEnemy, reachableTiles, resolveStrike,
  unitAt, unitById,
} from "./battle-engine.js";
import { VIEW, drawBackdrop, drawBoard, spawnBurst, tileCenter } from "./terraced-renderer.js";
import { actionButtons, campaignCards, drawCampaign, drawHud, drawResult, resultButtons } from "./hud-panels.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

let screen = "campaign";
let state = createBattle(0, Number(params.get("seed") || 7));
let busy = false;
let undoSnapshot = null;
let hoverCard = -1;
const ui = { moveTiles: null, attackTiles: null, abilityTiles: null, path: null, forecast: null, hoverUnit: null, cursor: state.cursor, showIntents: true, canUndo: false };

// --- tiny synthesized sound -------------------------------------------------
let audio = null, muted = false;
function ensureAudio() {
  if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { audio = null; } }
  if (audio && audio.state === "suspended") audio.resume();
}
function tone(freq, dur = 0.12, type = "sine", gain = 0.05, slide = 0) {
  if (!audio || muted) return;
  const t = audio.currentTime;
  const osc = audio.createOscillator(), g = audio.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(audio.destination);
  osc.start(t); osc.stop(t + dur);
}
const sfx = {
  select: () => tone(660, 0.07, "triangle", 0.04),
  move: () => tone(330, 0.06, "triangle", 0.025),
  hit: () => { tone(180, 0.16, "sawtooth", 0.06, -110); tone(90, 0.2, "square", 0.04, -40); },
  crit: () => { tone(880, 0.22, "sawtooth", 0.06, 520); tone(140, 0.25, "square", 0.05, -70); },
  miss: () => tone(520, 0.14, "sine", 0.035, 260),
  heal: () => { tone(523, 0.18, "sine", 0.045); setTimeout(() => tone(784, 0.24, "sine", 0.045), 110); },
  star: () => { tone(1175, 0.3, "triangle", 0.05, -500); tone(196, 0.35, "sawtooth", 0.045, -80); },
  death: () => tone(220, 0.4, "triangle", 0.05, -150),
  victory: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.34, "triangle", 0.055), i * 150)),
  defeat: () => [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.4, "triangle", 0.05), i * 200)),
};

// --- animation helpers ------------------------------------------------------
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function animateMove(unit, path) {
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const steps = 9;
    for (let s = 1; s <= steps; s++) {
      unit.px = from.x + ((to.x - from.x) * s) / steps;
      unit.py = from.y + ((to.y - from.y) * s) / steps - Math.sin((s / steps) * Math.PI) * 0.12;
      await wait(16);
    }
    unit.px = to.x; unit.py = to.y;
    sfx.move();
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  unit.px = unit.x; unit.py = unit.y;
}

function addFloater(unit, text, color, size = 24) {
  const c = tileCenter(unit.x, unit.y);
  state.floaters.push({ x: c.x, y: c.y - 46, text, color, size, life: 1.4 });
}

async function strikeSequence(attacker, defender, opts = {}) {
  const c = tileCenter(defender.x, defender.y);
  const dx = Math.sign(defender.x - attacker.x), dy = Math.sign(defender.y - attacker.y);
  for (let s = 0; s <= 5; s++) { attacker.lungeX = dx * s * 4; attacker.lungeY = dy * s * 4; await wait(16); }
  const result = resolveStrike(state, attacker, defender, opts);
  if (result.hit) {
    result.crit ? sfx.crit() : sfx.hit();
    spawnBurst(state, c.x, c.y - 14, result.crit ? "#ffd94d" : "#ff8a70", result.crit ? 26 : 16);
    addFloater(defender, result.crit ? `CRIT ${result.dmg}!` : `-${result.dmg}`, result.crit ? "#ffd94d" : "#ffffff", result.crit ? 30 : 25);
    state.shake = result.crit ? 7 : 4;
    state.log.push(`${attacker.name} ${result.crit ? "crits" : "hits"} ${defender.name} for ${result.dmg}.`);
    if (defender.dead) { sfx.death(); addFloater(defender, "FELLED", "#ffb0a0", 22); state.log.push(`${defender.name} is felled!`); }
  } else {
    sfx.miss();
    addFloater(defender, "MISS", "#cfe8ff", 22);
    const why = result.forecast.notes.find((n) => n.includes("cover") || n.includes("Uphill")) || "the blow goes wide";
    state.log.push(`${attacker.name} misses ${defender.name} — ${why.toLowerCase()}.`);
  }
  for (let s = 5; s >= 0; s--) { attacker.lungeX = dx * s * 4; attacker.lungeY = dy * s * 4; await wait(16); }
  attacker.lungeX = 0; attacker.lungeY = 0;
  await wait(240);
  return result;
}

function finishUnit(unit) {
  unit.acted = true;
  state.selectedId = null;
  state.mode = "idle";
  undoSnapshot = null;
  computeIntents(state);
  const result = checkResult(state);
  if (result) endBattle(result);
}

function endBattle(result) {
  state.result = result;
  result === "victory" ? sfx.victory() : sfx.defeat();
  state.log.push(result === "victory" ? "Dawn is ours!" : "The vanguard has fallen…");
}

function startMap(index) {
  state = createBattle(index, 11 + index * 13);
  screen = "battle";
  undoSnapshot = null;
  ui.cursor = state.cursor;
  computeIntents(state);
  state.log.push(state.map.intro);
}

// --- player actions ---------------------------------------------------------
function selected() { return state.selectedId ? unitById(state, state.selectedId) : null; }

function abilityTargets(unit) {
  const kind = CLASSES[unit.cls].ability.kind;
  const enemies = living(state, "enemy"), allies = living(state, "player");
  if (kind === "heal") return allies.filter((a) => manhattan(unit, a) <= 2);
  if (kind === "iaido") return enemies.filter((e) => manhattan(unit, e) === 1);
  if (kind === "longshot") return enemies.filter((e) => { const d = manhattan(unit, e); return d >= 2 && d <= 5; });
  if (kind === "line") return enemies.filter((e) => (e.x === unit.x || e.y === unit.y) && manhattan(unit, e) <= 2);
  return []; // aoe targets tiles, not units
}

async function useAbility(unit, targetTile, targetUnit) {
  const ability = CLASSES[unit.cls].ability;
  unit.cooldown = ability.cd + 1; // ticks down at each of your phase starts
  busy = true;
  if (ability.kind === "heal") {
    const amount = Math.min(13, targetUnit.maxHp - targetUnit.hp);
    targetUnit.hp += amount;
    state.stats.healed += amount;
    sfx.heal();
    const c = tileCenter(targetUnit.x, targetUnit.y);
    spawnBurst(state, c.x, c.y - 16, "#9fe8a8", 20, 80);
    addFloater(targetUnit, `+${amount}`, "#9fe8a8", 26);
    state.log.push(`${unit.name} mends ${targetUnit.name} for ${amount}.`);
    await wait(420);
  } else if (ability.kind === "aoe") {
    sfx.star();
    state.shake = 8;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const c = tileCenter(targetTile.x + dx, targetTile.y + dy);
      spawnBurst(state, c.x, c.y - 20, "#c9a0ff", 12, 110);
      spawnBurst(state, c.x, c.y - 30, "#ffe9a8", 6, 70);
    }
    await wait(300);
    const victims = living(state, "enemy").filter(
      (e) => Math.abs(e.x - targetTile.x) <= 1 && Math.abs(e.y - targetTile.y) <= 1);
    for (const victim of victims) {
      const dmg = Math.max(2, CLASSES[unit.cls].atk - Math.floor(CLASSES[victim.cls].def / 2));
      victim.hp = Math.max(0, victim.hp - dmg);
      victim.flash = 1;
      if (victim.hp === 0) { victim.dead = true; state.stats.ko++; }
      state.stats.dealt += dmg;
      addFloater(victim, `-${dmg}`, "#e6ccff", 25);
      state.log.push(`Starfall sears ${victim.name} for ${dmg}.`);
    }
    if (!victims.length) state.log.push("Starfall scorches empty earth.");
    await wait(420);
  } else if (ability.kind === "line") {
    const dx = Math.sign(targetUnit.x - unit.x), dy = Math.sign(targetUnit.y - unit.y);
    const second = unitAt(state, unit.x + dx * 2, unit.y + dy * 2);
    await strikeSequence(unit, targetUnit, { ability: "line", noCounter: true });
    if (second && second.team === "enemy" && !second.dead)
      await strikeSequence(unit, second, { ability: "line", noCounter: true });
  } else {
    await strikeSequence(unit, targetUnit, { ability: ability.kind, noCounter: ability.kind === "longshot" });
    if (!targetUnit.dead && ability.kind === "iaido" && canAttack(state, targetUnit, unit))
      await strikeSequence(targetUnit, unit, { noCounter: true });
  }
  busy = false;
  finishUnit(unit);
}

async function playerStrike(unit, defender) {
  busy = true;
  await strikeSequence(unit, defender);
  if (!defender.dead && canAttack(state, defender, unit))
    await strikeSequence(defender, unit, { noCounter: true });
  busy = false;
  finishUnit(unit);
}

async function endTurn() {
  if (busy || state.phase !== "player" || state.result) return;
  busy = true;
  state.selectedId = null; state.mode = "idle"; undoSnapshot = null;
  state.phase = "enemy";
  state.log.push("The raiders move…");
  await wait(420);
  for (const enemy of living(state, "enemy")) {
    if (state.result) break;
    const plan = planEnemy(state, enemy);
    if (plan.path.length > 1) await animateMove(enemy, plan.path);
    const target = plan.targetId ? unitById(state, plan.targetId) : null;
    if (target && !target.dead && canAttack(state, enemy, target)) {
      await strikeSequence(enemy, target);
      if (!target.dead && canAttack(state, target, enemy))
        await strikeSequence(target, enemy, { noCounter: true });
    }
    const result = checkResult(state);
    if (result) { endBattle(result); break; }
    await wait(160);
  }
  if (!state.result) {
    state.turn++;
    const result = checkResult(state);
    if (result) { endBattle(result); }
    else {
      for (const wave of state.map.reinforcements || []) {
        if (wave.turn === state.turn && !state.spawnedWaves.has(wave.turn)) {
          state.spawnedWaves.add(wave.turn);
          for (const spec of wave.units) {
            const c = CLASSES[spec.cls];
            state.units.push({
              id: Math.max(...state.units.map((u) => u.id)) + 1, cls: spec.cls, name: spec.name,
              team: "enemy", x: spec.x, y: spec.y, hp: c.hp, maxHp: c.hp, acted: false,
              moved: false, cooldown: 0, px: spec.x, py: spec.y, lungeX: 0, lungeY: 0, flash: 0, dead: false,
            });
          }
          state.log.push("More raiders crest the ridge!");
        }
      }
      for (const unit of living(state, "player")) {
        unit.acted = false; unit.moved = false;
        unit.cooldown = Math.max(0, unit.cooldown - 1);
      }
      state.phase = "player";
      state.log.push(`Turn ${state.turn} — your phase.`);
      computeIntents(state);
    }
  }
  busy = false;
}

// --- input ------------------------------------------------------------------
function tileFromPoint(px, py) {
  const x = Math.floor((px - VIEW.ox) / VIEW.tile);
  const y = Math.floor((py - VIEW.oy) / VIEW.tile);
  return x >= 0 && y >= 0 && x < GRID_W && y < GRID_H ? { x, y } : null;
}

async function clickTile(tile) {
  if (busy || state.phase !== "player" || state.result) return;
  const unit = selected();
  const clicked = unitAt(state, tile.x, tile.y);
  if (unit && state.mode === "ability") {
    const kind = CLASSES[unit.cls].ability.kind;
    if (kind === "aoe" && manhattan(unit, tile) <= 3 && manhattan(unit, tile) >= 1) {
      return useAbility(unit, tile, null);
    }
    if (clicked && abilityTargets(unit).some((t) => t.id === clicked.id)) {
      return useAbility(unit, tile, clicked);
    }
  }
  if (unit && (state.mode === "attack" || state.mode === "move" || state.mode === "action")
      && clicked && clicked.team === "enemy" && canAttack(state, unit, clicked)) {
    return playerStrike(unit, clicked);
  }
  if (unit && state.mode === "move" && !unit.moved) {
    const dest = reachableTiles(state, unit).find((t) => t.x === tile.x && t.y === tile.y);
    if (dest && (dest.x !== unit.x || dest.y !== unit.y)) {
      undoSnapshot = { unitId: unit.id, x: unit.x, y: unit.y };
      busy = true;
      await animateMove(unit, dest.path);
      unit.moved = true;
      state.mode = "action";
      busy = false;
      computeIntents(state);
      return;
    }
  }
  if (clicked && clicked.team === "player" && !clicked.acted) {
    state.selectedId = clicked.id;
    state.mode = clicked.moved ? "action" : "move";
    undoSnapshot = null;
    sfx.select();
    return;
  }
  if (!clicked) { state.selectedId = null; state.mode = "idle"; }
}

function clickButton(id) {
  const unit = selected();
  if (id === "endturn") return endTurn();
  if (!unit || busy) return;
  if (id === "attack") state.mode = state.mode === "attack" ? "action" : "attack";
  if (id === "ability" && unit.cooldown === 0) state.mode = state.mode === "ability" ? "action" : "ability";
  if (id === "wait") { state.log.push(`${unit.name} holds position.`); finishUnit(unit); }
  if (id === "undo" && undoSnapshot && undoSnapshot.unitId === unit.id) {
    unit.x = undoSnapshot.x; unit.y = undoSnapshot.y;
    unit.px = unit.x; unit.py = unit.y; unit.moved = false;
    state.mode = "move"; undoSnapshot = null;
    computeIntents(state);
  }
  if (id === "seize") {
    state.log.push(`${unit.name} rings the shrine bell — first light breaks!`);
    unit.acted = true;
    endBattle("victory");
  }
  sfx.select();
}

function pointerPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW.w,
    y: ((event.clientY - rect.top) / rect.height) * VIEW.h,
  };
}

canvas.addEventListener("pointermove", (event) => {
  const p = pointerPos(event);
  if (screen === "campaign") {
    hoverCard = campaignCards().findIndex((c) => p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h);
    return;
  }
  const tile = tileFromPoint(p.x, p.y);
  if (tile) { state.cursor = tile; ui.cursor = tile; }
});

canvas.addEventListener("pointerdown", (event) => {
  ensureAudio();
  const p = pointerPos(event);
  if (screen === "campaign") {
    const card = campaignCards().find((c) => p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h);
    if (card) { sfx.select(); startMap(card.mapIndex); }
    return;
  }
  if (state.result) {
    const b = resultButtons(state).find((btn) => p.x >= btn.x && p.x <= btn.x + btn.w && p.y >= btn.y && p.y <= btn.y + btn.h);
    if (b) {
      if (b.id === "next") startMap(state.mapIndex + 1);
      else if (b.id === "replay") startMap(state.mapIndex);
      else { screen = "campaign"; state = createBattle(0, 7); computeIntents(state); }
    }
    return;
  }
  const button = actionButtons(state, ui).find(
    (b) => !b.disabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (button) return clickButton(button.id);
  const tile = tileFromPoint(p.x, p.y);
  if (tile) clickTile(tile);
});

window.addEventListener("keydown", (event) => {
  ensureAudio();
  const key = event.key.toLowerCase();
  if (key === "m") { muted = !muted; return; }
  if (screen !== "battle" || busy) return;
  const cursor = state.cursor;
  if (key === "arrowleft") cursor.x = Math.max(0, cursor.x - 1);
  else if (key === "arrowright") cursor.x = Math.min(GRID_W - 1, cursor.x + 1);
  else if (key === "arrowup") cursor.y = Math.max(0, cursor.y - 1);
  else if (key === "arrowdown") cursor.y = Math.min(GRID_H - 1, cursor.y + 1);
  else if (key === "enter" || key === " ") { event.preventDefault(); clickTile({ ...cursor }); }
  else if (key === "tab") {
    event.preventDefault();
    const ready = living(state, "player").filter((u) => !u.acted);
    if (ready.length) {
      const idx = ready.findIndex((u) => u.id === state.selectedId);
      const next = ready[(idx + 1) % ready.length];
      state.selectedId = next.id;
      state.mode = next.moved ? "action" : "move";
      state.cursor = { x: next.x, y: next.y };
      sfx.select();
    }
  }
  else if (key === "e") endTurn();
  else if (key === "a") clickButton("attack");
  else if (key === "q") clickButton("ability");
  else if (key === "escape") { state.selectedId = null; state.mode = "idle"; }
  ui.cursor = state.cursor;
});

// --- per-frame ui derivation ------------------------------------------------
function deriveUi() {
  const unit = selected();
  ui.moveTiles = null; ui.attackTiles = null; ui.abilityTiles = null;
  ui.path = null; ui.forecast = null;
  ui.canUndo = !!(undoSnapshot && unit && undoSnapshot.unitId === unit.id);
  ui.hoverUnit = unitAt(state, state.cursor.x, state.cursor.y);
  if (!unit || state.phase !== "player" || state.result) return;
  if (state.mode === "move" && !unit.moved) {
    ui.moveTiles = reachableTiles(state, unit);
    ui.attackTiles = living(state, "enemy")
      .filter((e) => canAttack(state, unit, e)).map((e) => ({ x: e.x, y: e.y }));
    const dest = ui.moveTiles.find((t) => t.x === state.cursor.x && t.y === state.cursor.y);
    if (dest) ui.path = dest.path;
  } else if (state.mode === "attack" || state.mode === "action") {
    ui.attackTiles = attackTilesFrom(state, unit);
  } else if (state.mode === "ability") {
    const kind = CLASSES[unit.cls].ability.kind;
    if (kind === "aoe") {
      ui.attackTiles = [];
      for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
        const d = manhattan(unit, { x, y });
        if (d >= 1 && d <= 3) ui.attackTiles.push({ x, y });
      }
      ui.abilityTiles = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = state.cursor.x + dx, y = state.cursor.y + dy;
        if (x >= 0 && y >= 0 && x < GRID_W && y < GRID_H) ui.abilityTiles.push({ x, y });
      }
    } else {
      ui.abilityTiles = abilityTargets(unit).map((t) => ({ x: t.x, y: t.y }));
    }
  }
  const hovered = ui.hoverUnit;
  if (hovered && hovered.team === "enemy") {
    if (state.mode === "ability" && CLASSES[unit.cls].ability.kind === "aoe"
        && Math.abs(hovered.x - state.cursor.x) <= 1 && Math.abs(hovered.y - state.cursor.y) <= 1) {
      ui.forecast = {
        attacker: unit, defender: hovered, abilityName: "Starfall — 3x3 starfire",
        f: {
          dmg: Math.max(2, CLASSES[unit.cls].atk - Math.floor(CLASSES[hovered.cls].def / 2)),
          hit: 100, crit: 0, counter: null, lethal: false,
          notes: ["Every raider in the violet 3x3 burns", "No counterattack against the sky"],
        },
      };
    } else if (state.mode === "ability" && abilityTargets(unit).some((t) => t.id === hovered.id)) {
      const kind = CLASSES[unit.cls].ability.kind;
      ui.forecast = {
        attacker: unit, defender: hovered, abilityName: CLASSES[unit.cls].ability.name,
        f: forecast(state, unit, hovered, { ability: kind, noCounter: kind === "longshot" || kind === "line" }),
      };
    } else if (canAttack(state, unit, hovered)) {
      ui.forecast = { attacker: unit, defender: hovered, f: forecast(state, unit, hovered) };
    }
  }
}

// Ambient falling leaves.
const leaves = Array.from({ length: 26 }, (_, i) => ({
  x: (i * 173) % VIEW.w, y: (i * 211) % VIEW.h, s: 2 + (i % 3), phase: i * 1.3,
}));
function drawLeaves(time) {
  ctx.fillStyle = "rgba(255,214,150,0.75)";
  for (const leaf of leaves) {
    const x = leaf.x + Math.sin(time * 0.001 + leaf.phase) * 22;
    const y = shot ? leaf.y : (leaf.y + time * 0.018 * leaf.s) % (VIEW.h + 20);
    ctx.save(); ctx.translate(x, y); ctx.rotate(time * 0.001 + leaf.phase);
    ctx.beginPath(); ctx.ellipse(0, 0, leaf.s * 1.8, leaf.s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

let lastTime = 0;
function frame(now) {
  const time = shot ? 1400 : now;
  const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
  lastTime = now;
  if (!shot) {
    for (const p of state.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt * 1.1;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    for (const f of state.floaters) { f.y -= 34 * dt; f.life -= dt * 0.8; }
    state.floaters = state.floaters.filter((f) => f.life > 0);
    for (const u of state.units) u.flash = Math.max(0, u.flash - dt * 2.4);
    state.shake = Math.max(0, state.shake - dt * 26);
  }
  deriveUi();
  drawBackdrop(ctx, time);
  drawBoard(ctx, state, ui, time);
  drawLeaves(time);
  if (screen === "campaign") drawCampaign(ctx, time, hoverCard);
  else {
    drawHud(ctx, state, ui, time);
    if (state.result) drawResult(ctx, state, time);
  }
  requestAnimationFrame(frame);
}

// --- screenshot staging (?shot=start|battle|aoe|victory) --------------------
function place(name, x, y, hp) {
  const unit = state.units.find((u) => u.name === name);
  unit.x = x; unit.y = y; unit.px = x; unit.py = y;
  if (hp) unit.hp = hp;
  return unit;
}
function stageShot() {
  if (!shot) { computeIntents(state); return; }
  if (shot === "start") { screen = "campaign"; computeIntents(state); return; }
  screen = "battle";
  if (shot === "battle") {
    state.turn = 3;
    place("Bram", 5, 4, 21); place("Sinta", 2, 2); place("Wira", 3, 5, 17);
    place("Kaito", 5, 6); place("Ayu", 4, 6);
    place("Ghor", 7, 4, 15); place("Marn", 8, 5); place("Fang", 8, 6, 12);
    place("Udo", 5, 2, 28); place("Vex", 9, 2); place("Sable", 9, 5);
    const archer = state.units.find((u) => u.name === "Sinta");
    state.selectedId = archer.id; state.mode = "move";
    state.cursor = { x: 5, y: 2 }; // hovering Udo: forecast shows high-ground math
    state.log = ["Kaito crits Fang for 14!", "Sinta holds the high terrace — Udo is in bow range."];
  } else if (shot === "aoe") {
    state = createBattle(2, 23);
    state.turn = 4;
    place("Bram", 5, 5, 19); place("Sinta", 4, 6); place("Wira", 6, 6, 15);
    place("Kaito", 7, 5); const ayu = place("Ayu", 5, 4);
    place("Udo", 5, 2, 26); place("Sable", 6, 2); place("Fang", 6, 3, 11);
    place("Ghor", 4, 3, 14);
    state.selectedId = ayu.id; state.mode = "ability";
    state.cursor = { x: 5, y: 2 };
    state.log = ["Ayu raises her talisman — Starfall will catch three raiders.", "The shrine bell is two climbs away."];
  } else if (shot === "victory") {
    state.turn = 6;
    place("Bram", 8, 4, 18); place("Sinta", 7, 3, 14); place("Wira", 7, 5);
    place("Kaito", 9, 5, 9); place("Ayu", 8, 6, 12);
    for (const enemy of living(state, "enemy")) enemy.dead = true;
    state.stats = { dealt: 96, taken: 41, ko: 6, healed: 26 };
    state.result = "victory";
    state.log = ["Udo is felled!", "Dawn is ours!"];
  }
  computeIntents(state);
  ui.cursor = state.cursor;
}

stageShot();
requestAnimationFrame(frame);
