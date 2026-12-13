// Verdant Vanguard — battle rules: movement over terraces, damage forecasts,
// enemy intent telegraphs and the raider AI. No drawing happens here.

import { CLASSES, GRID_H, GRID_W, MAPS, TERRAIN } from "./world-data.js";

let nextId = 1;

export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createBattle(mapIndex, seed = 7) {
  const map = MAPS[mapIndex];
  const units = map.units.map((u) => {
    const c = CLASSES[u.cls];
    return {
      id: nextId++, cls: u.cls, name: u.name, team: u.team, x: u.x, y: u.y,
      hp: c.hp, maxHp: c.hp, acted: false, moved: false, cooldown: 0,
      px: u.x, py: u.y, lungeX: 0, lungeY: 0, flash: 0, dead: false,
    };
  });
  return {
    mapIndex, map, units, turn: 1, phase: "player", rng: seededRandom(seed),
    selectedId: null, mode: "idle", cursor: { x: 2, y: 4 }, hover: null,
    log: [`${map.title} — ${map.objectiveText}.`], intents: [], particles: [],
    floaters: [], shake: 0, result: null, stats: { dealt: 0, taken: 0, ko: 0, healed: 0 },
    spawnedWaves: new Set(),
  };
}

export const inGrid = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
export const terrainAt = (s, x, y) => TERRAIN[s.map.terrain[y][x]];
export const elevationAt = (s, x, y) => Number(s.map.elevation[y][x]);
export const unitAt = (s, x, y) => s.units.find((u) => !u.dead && u.x === x && u.y === y) || null;
export const unitById = (s, id) => s.units.find((u) => u.id === id) || null;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const living = (s, team) => s.units.filter((u) => !u.dead && u.team === team);

// Dijkstra over terrain costs; enemies block, allies may be passed through.
export function reachableTiles(state, unit) {
  const move = CLASSES[unit.cls].move;
  const dist = new Map(), prev = new Map();
  const key = (x, y) => `${x},${y}`;
  dist.set(key(unit.x, unit.y), 0);
  const queue = [{ x: unit.x, y: unit.y, d: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.d - b.d);
    const cur = queue.shift();
    if (cur.d > dist.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inGrid(x, y)) continue;
      const t = terrainAt(state, x, y);
      if (!t.passable) continue;
      const occ = unitAt(state, x, y);
      if (occ && occ.team !== unit.team) continue;
      const climb = Math.max(0, elevationAt(state, x, y) - elevationAt(state, cur.x, cur.y));
      const nd = cur.d + t.cost + climb;
      if (nd <= move && nd < (dist.get(key(x, y)) ?? Infinity)) {
        dist.set(key(x, y), nd);
        prev.set(key(x, y), cur);
        queue.push({ x, y, d: nd });
      }
    }
  }
  const tiles = [];
  for (const [k, d] of dist) {
    const [x, y] = k.split(",").map(Number);
    const occ = unitAt(state, x, y);
    if (occ && occ.id !== unit.id) continue;
    const path = [];
    let node = { x, y };
    while (node) { path.unshift({ x: node.x, y: node.y }); node = prev.get(key(node.x, node.y)); }
    tiles.push({ x, y, cost: d, path });
  }
  return tiles;
}

// High ground stretches a ranged weapon by one tile.
export function effectiveRange(state, unit, from = unit) {
  const [min, max] = CLASSES[unit.cls].range;
  return [min, max + (max >= 2 && elevationAt(state, from.x, from.y) >= 1 ? 1 : 0)];
}

export function attackTilesFrom(state, unit, from = unit) {
  const [min, max] = effectiveRange(state, unit, from);
  const tiles = [];
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    const d = Math.abs(x - from.x) + Math.abs(y - from.y);
    if (d >= min && d <= max) tiles.push({ x, y });
  }
  return tiles;
}

export function canAttack(state, attacker, defender, from = attacker) {
  const [min, max] = effectiveRange(state, attacker, from);
  const d = Math.abs(defender.x - from.x) + Math.abs(defender.y - from.y);
  return d >= min && d <= max;
}

// The forecast panel's numbers: every modifier is named so a miss never
// feels arbitrary — cover, paddy footing and height all show their work.
export function forecast(state, attacker, defender, opts = {}) {
  const a = CLASSES[attacker.cls], d = CLASSES[defender.cls];
  const from = opts.from || attacker;
  const elevDiff = elevationAt(state, from.x, from.y) - elevationAt(state, defender.x, defender.y);
  const cover = terrainAt(state, defender.x, defender.y);
  const notes = [];
  let dmg = a.atk - d.def - cover.def;
  let hit = 88 - cover.evade;
  let crit = a.crit;
  if (elevDiff > 0) { dmg += 2; hit += 15; notes.push("High ground +2 dmg, +15 hit"); }
  if (elevDiff < 0) { hit -= 15; notes.push("Uphill shot −15 hit"); }
  if (cover.evade > 0) notes.push(`${cover.name} cover −${cover.evade} hit`);
  if (cover.evade < 0) notes.push("Paddy footing +10 hit against them");
  if (cover.def > 0) notes.push(`${cover.name} −${cover.def} dmg taken`);
  if (opts.ability === "iaido") { crit = 100; notes.push("Iaido: critical guaranteed"); }
  if (opts.ability === "longshot") { crit += 40; notes.push("Long Shot +40 crit"); }
  if (opts.ability === "line") { dmg += 2; notes.push("Piercing Thrust ignores cover"); hit = 88 + (elevDiff > 0 ? 15 : 0); }
  dmg = Math.max(1, dmg);
  hit = Math.max(5, Math.min(100, hit));
  let counter = null;
  if (!opts.noCounter && canAttack(state, defender, attacker, defender)) {
    const cElev = elevationAt(state, defender.x, defender.y) - elevationAt(state, from.x, from.y);
    const aCover = terrainAt(state, from.x, from.y);
    counter = {
      dmg: Math.max(1, d.atk - a.def - aCover.def + (cElev > 0 ? 2 : 0)),
      hit: Math.max(5, Math.min(100, 88 - aCover.evade + (cElev > 0 ? 15 : cElev < 0 ? -15 : 0))),
      crit: d.crit,
    };
  }
  return { dmg, hit, crit, counter, notes, lethal: dmg >= defender.hp };
}

export function resolveStrike(state, attacker, defender, opts = {}) {
  const f = forecast(state, attacker, defender, opts);
  const roll = state.rng() * 100;
  if (roll > f.hit) return { hit: false, crit: false, dmg: 0, forecast: f };
  const crit = state.rng() * 100 < f.crit;
  const dmg = crit ? Math.round(f.dmg * 1.6) : f.dmg;
  defender.hp = Math.max(0, defender.hp - dmg);
  defender.flash = 1;
  if (defender.hp === 0) defender.dead = true;
  if (attacker.team === "player") state.stats.dealt += dmg; else state.stats.taken += dmg;
  if (defender.dead && attacker.team === "player") state.stats.ko++;
  return { hit: true, crit, dmg, forecast: f };
}

export function turnOrder(state) {
  return [...state.units].filter((u) => !u.dead)
    .sort((a, b) => CLASSES[b.cls].speed - CLASSES[a.cls].speed || a.id - b.id);
}

// Telegraph: where each raider means to strike next enemy phase, recomputed
// whenever the board changes so the player can always plan around it.
export function computeIntents(state) {
  state.intents = living(state, "enemy").map((enemy) => {
    const plan = planEnemy(state, enemy);
    return { enemyId: enemy.id, targetId: plan.targetId, x: plan.dest.x, y: plan.dest.y };
  });
  return state.intents;
}

export function planEnemy(state, enemy) {
  const targets = living(state, "player");
  let best = null;
  for (const tile of reachableTiles(state, enemy)) {
    for (const target of targets) {
      if (!canAttack(state, enemy, target, tile)) continue;
      const f = forecast(state, enemy, target, { from: tile });
      let score = f.dmg * (f.hit / 100) + (f.lethal ? 40 : 0) - tile.cost * 0.4;
      if (target.cls === "monk" || target.cls === "onmyoji") score += 3;
      if (f.counter) score -= f.counter.dmg * (f.counter.hit / 100) * 0.7;
      if (!best || score > best.score) best = { score, dest: tile, path: tile.path, targetId: target.id };
    }
  }
  if (best) return best;
  // No strike in reach: advance on the nearest vanguard, preferring height.
  let fallback = null;
  for (const tile of reachableTiles(state, enemy)) {
    const nearest = Math.min(...targets.map((t) => Math.abs(t.x - tile.x) + Math.abs(t.y - tile.y)));
    const score = -nearest * 3 + elevationAt(state, tile.x, tile.y) * 2
      + terrainAt(state, tile.x, tile.y).evade / 10 - tile.cost * 0.2;
    if (!fallback || score > fallback.score) fallback = { score, dest: tile, path: tile.path, targetId: null };
  }
  return fallback || { dest: { x: enemy.x, y: enemy.y }, path: [{ x: enemy.x, y: enemy.y }], targetId: null };
}

export function checkResult(state) {
  if (living(state, "player").length === 0) return "defeat";
  const { objective, surviveTurns } = state.map;
  if (objective === "defeat" && living(state, "enemy").length === 0) return "victory";
  if (objective === "survive" && state.turn > surviveTurns) return "victory";
  if (objective === "seize" && living(state, "enemy").length === 0) return "victory";
  return null;
}
