// Verdant Vanguard — paper-and-wood HUD: turn-order ribbon, unit cards,
// damage forecast, enemy intent list, campaign and victory overlays.

import { CLASSES, MAPS } from "./world-data.js";
import { elevationAt, living, terrainAt, turnOrder, unitById } from "./battle-engine.js";
import { VIEW, drawUnitFigure } from "./terraced-renderer.js";

const INK = "#2e2418", PAPER = "#f6ecd7", PAPER2 = "#efe0c2", WOOD = "#6e4f2a", GOLD = "#c9972f";

function panel(ctx, x, y, w, h, fill = PAPER) {
  ctx.fillStyle = "rgba(30,22,14,0.35)";
  ctx.beginPath(); ctx.roundRect(x + 3, y + 5, w, h, 12); ctx.fill();
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, fill); g.addColorStop(1, PAPER2);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = WOOD; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = "rgba(201,151,47,0.65)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x + 5, y + 5, w - 10, h - 10, 9); ctx.stroke();
}

function text(ctx, str, x, y, size = 15, color = INK, align = "left", bold = false, font = "Georgia, serif") {
  ctx.fillStyle = color;
  ctx.font = `${bold ? "bold " : ""}${size}px ${font}`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

export function actionButtons(state, ui) {
  const x = VIEW.panelX + 16, w = 376;
  const buttons = [];
  const sel = state.selectedId ? unitById(state, state.selectedId) : null;
  if (state.phase === "player" && sel && sel.team === "player" && !sel.acted && !state.result) {
    const ability = CLASSES[sel.cls].ability;
    buttons.push({ id: "attack", label: "⚔ Attack", x, y: 512, w: 182, h: 44, active: state.mode === "attack" });
    buttons.push({
      id: "ability", x: x + 194, y: 512, w: 182, h: 44, active: state.mode === "ability",
      label: sel.cooldown > 0 ? `✦ ${ability.name} (${sel.cooldown})` : `✦ ${ability.name}`,
      disabled: sel.cooldown > 0,
    });
    const onShrine = state.map.terrain[sel.y][sel.x] === "s";
    if (state.map.objective === "seize" && onShrine)
      buttons.push({ id: "seize", label: "⛩ SEIZE THE SHRINE", x, y: 564, w: 250, h: 44, gold: true });
    buttons.push({ id: "wait", label: "Wait", x: onShrine && state.map.objective === "seize" ? x + 262 : x, y: 564, w: onShrine && state.map.objective === "seize" ? 114 : 182, h: 44 });
    if (!(onShrine && state.map.objective === "seize"))
      buttons.push({ id: "undo", label: "↩ Undo move", x: x + 194, y: 564, w: 182, h: 44, disabled: !ui.canUndo });
  }
  buttons.push({ id: "endturn", label: state.phase === "player" ? "End Turn  ▸" : "Raiders moving…", x, y: 620, w, h: 52, gold: true, disabled: state.phase !== "player" || !!state.result });
  return buttons;
}

function drawButton(ctx, b) {
  const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
  if (b.disabled) { g.addColorStop(0, "#b8ab90"); g.addColorStop(1, "#a2947a"); }
  else if (b.gold) { g.addColorStop(0, "#e9b84c"); g.addColorStop(1, "#c9972f"); }
  else if (b.active) { g.addColorStop(0, "#7fb069"); g.addColorStop(1, "#5d8f4e"); }
  else { g.addColorStop(0, "#fdf6e3"); g.addColorStop(1, "#ecd9ae"); }
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 10); ctx.fill();
  ctx.strokeStyle = WOOD; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 6, b.h > 48 ? 20 : 16.5,
    b.disabled ? "#6b5f4a" : b.gold ? "#3d2c10" : INK, "center", true);
}

export function drawHud(ctx, state, ui, time) {
  // Top banner.
  panel(ctx, 18, 12, VIEW.w - 36, 66);
  text(ctx, "VERDANT VANGUARD", 40, 40, 27, "#33513c", "left", true);
  text(ctx, "tactics of the dawn terraces", 42, 63, 14.5, "#7a6a4d", "left", false, "Georgia, serif");
  text(ctx, state.map.title, 660, 38, 21, INK, "center", true);
  text(ctx, `Objective: ${state.map.objectiveText}`, 660, 62, 15, "#6b5a3e", "center");
  const phase = state.result ? (state.result === "victory" ? "VICTORY" : "DEFEAT")
    : state.phase === "player" ? "YOUR PHASE" : "RAIDER PHASE";
  text(ctx, `Turn ${state.turn}`, 1236, 38, 21, INK, "right", true);
  text(ctx, phase, 1236, 62, 15, state.phase === "player" ? "#3c7a46" : "#b03a2e", "right", true);

  const px = VIEW.panelX;
  panel(ctx, px, 84, 408, 608);
  // Turn-order ribbon: fastest first, acted units dimmed.
  text(ctx, "TURN ORDER", px + 18, 112, 13, "#7a6a4d", "left", true);
  const order = turnOrder(state).slice(0, 11);
  order.forEach((unit, i) => {
    const cx = px + 30 + i * 34.5, cy = 140;
    ctx.fillStyle = unit.team === "player" ? "#dceccb" : "#f3d2cd";
    ctx.beginPath(); ctx.arc(cx, cy, 16.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = state.selectedId === unit.id ? GOLD : unit.team === "player" ? "#5d8f4e" : "#b03a2e";
    ctx.lineWidth = state.selectedId === unit.id ? 3.4 : 1.8; ctx.stroke();
    ctx.save();
    if (unit.acted) ctx.globalAlpha = 0.4;
    drawUnitFigure(ctx, unit, cx, cy + 9, 0.52, time);
    ctx.restore();
  });

  // Unit card: selected, else hovered.
  const focus = (state.selectedId && unitById(state, state.selectedId)) || ui.hoverUnit;
  let y = 176;
  if (focus) {
    const c = CLASSES[focus.cls];
    ctx.fillStyle = focus.team === "player" ? "#e4efce" : "#f6ddd6";
    ctx.beginPath(); ctx.roundRect(px + 16, y, 376, 148, 10); ctx.fill();
    ctx.strokeStyle = "rgba(110,79,42,0.5)"; ctx.lineWidth = 1.4; ctx.stroke();
    drawUnitFigure(ctx, focus, px + 58, y + 66, 1.5, time);
    text(ctx, focus.name, px + 104, y + 34, 24, INK, "left", true);
    text(ctx, `${c.label} · ${focus.team === "player" ? "Vanguard" : "Raider"}`, px + 104, y + 56, 15, "#6b5a3e");
    // HP bar
    ctx.fillStyle = "#d8c9a3"; ctx.beginPath(); ctx.roundRect(px + 104, y + 66, 200, 15, 7); ctx.fill();
    ctx.fillStyle = focus.team === "player" ? "#58a65c" : "#d64545";
    ctx.beginPath(); ctx.roundRect(px + 104, y + 66, 200 * (focus.hp / focus.maxHp), 15, 7); ctx.fill();
    text(ctx, `${focus.hp} / ${focus.maxHp} HP`, px + 312, y + 78, 15, INK, "left", true);
    const terr = terrainAt(state, focus.x, focus.y);
    text(ctx, `ATK ${c.atk}   DEF ${c.def}   MOV ${c.move}   RNG ${c.range[0]}–${c.range[1]}   CRIT ${c.crit}%`,
      px + 104, y + 102, 14, INK, "left", true);
    text(ctx, `On ${terr.name} · height ${elevationAt(state, focus.x, focus.y)}${terr.evade ? ` · cover ${terr.evade}` : ""}`,
      px + 104, y + 124, 14, "#6b5a3e");
    if (c.ability) text(ctx, `✦ ${c.ability.name}: ${c.ability.desc}`, px + 22, y + 142, 13.5, "#5b4a7a");
  } else {
    text(ctx, "Select a vanguard to move.", px + 204, y + 60, 18, "#6b5a3e", "center", true);
    text(ctx, "Blue tiles are reachable — height, bamboo", px + 204, y + 88, 14.5, "#7a6a4d", "center");
    text(ctx, "cover and paddy footing all change the odds.", px + 204, y + 110, 14.5, "#7a6a4d", "center");
  }

  // Forecast card, or the enemy intent list when no target is hovered.
  y = 338;
  if (ui.forecast) {
    const { attacker, defender, f, abilityName } = ui.forecast;
    ctx.fillStyle = "#fbeed3";
    ctx.beginPath(); ctx.roundRect(px + 16, y, 376, 160, 10); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, abilityName ? `✦ ${abilityName}` : "DAMAGE FORECAST", px + 32, y + 28, 14, "#8a6a1f", "left", true);
    drawUnitFigure(ctx, attacker, px + 62, y + 78, 1.05, time);
    text(ctx, "▸", px + 104, y + 76, 26, "#b03a2e", "center", true);
    drawUnitFigure(ctx, defender, px + 146, y + 78, 1.05, time);
    text(ctx, `${attacker.name} → ${defender.name}`, px + 190, y + 52, 18, INK, "left", true);
    text(ctx, `${f.dmg} dmg · ${f.hit}% hit · ${f.crit}% crit`, px + 190, y + 78, 15.5, "#b03a2e", "left", true);
    if (f.lethal) text(ctx, "☠ Lethal blow!", px + 190, y + 100, 15, "#b03a2e", "left", true);
    else if (f.counter) text(ctx, `Counter: ${f.counter.dmg} dmg · ${f.counter.hit}% hit`, px + 190, y + 100, 15, "#6b5a3e");
    else text(ctx, "No counterattack.", px + 190, y + 100, 15, "#3c7a46");
    f.notes.slice(0, 2).forEach((note, i) => text(ctx, `· ${note}`, px + 32, y + 130 + i * 20, 13.5, "#6b5a3e"));
  } else {
    text(ctx, "⚠ RAIDER INTENT — next enemy phase", px + 18, y + 22, 14, "#b03a2e", "left", true);
    const intents = state.intents.slice(0, 6);
    intents.forEach((intent, i) => {
      const enemy = unitById(state, intent.enemyId);
      const target = intent.targetId ? unitById(state, intent.targetId) : null;
      if (!enemy || enemy.dead) return;
      const ry = y + 48 + i * 24;
      drawUnitFigure(ctx, enemy, px + 36, ry - 4, 0.5, time);
      text(ctx, target ? `${enemy.name} will strike ${target.name}` : `${enemy.name} advances…`,
        px + 58, ry, 15, target ? "#8e2f38" : "#6b5a3e", "left", !!target);
    });
    if (!intents.length) text(ctx, "No raiders remain.", px + 18, y + 52, 15, "#3c7a46");
  }

  for (const b of actionButtons(state, ui)) drawButton(ctx, b);

  // Bottom log + controls.
  panel(ctx, 18, 700, VIEW.w - 36, 84);
  const lines = state.log.slice(-2);
  lines.forEach((line, i) => text(ctx, line, 40, 730 + i * 24, 16, i === lines.length - 1 ? INK : "#8a7a5c"));
  text(ctx, "Click unit → blue tile to move → red tile to strike · Tab cycle · E end turn · Esc cancel · M mute",
    1240, 766, 13.5, "#7a6a4d", "right");
}

const MINI_COLORS = { ".": "#7fae56", "~": "#7fc4c9", "b": "#4c7a40", "#": "#8a8d84", "=": "#b08954", "r": "#4f93b8", "s": "#e8b84b", "f": "#557f49" };

export function campaignCards() {
  return MAPS.map((map, i) => ({ id: `map${i}`, mapIndex: i, x: 120 + i * 360, y: 330, w: 330, h: 300 }));
}

export function drawCampaign(ctx, time, hoverIndex = -1) {
  // Deep scrim plus solid title/footer plaques: the campaign text must sit
  // on its own ground, never raw over the board showing through behind it.
  ctx.fillStyle = "rgba(24,28,44,0.62)"; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const plaque = (x, y, w, h) => {
    ctx.fillStyle = "rgba(22,28,48,0.90)";
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
    ctx.strokeStyle = "rgba(242,193,78,0.85)"; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.strokeStyle = "rgba(242,193,78,0.35)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x + 6, y + 6, w - 12, h - 12, 12); ctx.stroke();
  };
  plaque(170, 40, 940, 242);
  plaque(200, 650, 880, 98);
  text(ctx, "VERDANT VANGUARD", VIEW.w / 2, 118, 64, "#fff3d6", "center", true);
  text(ctx, "Five defenders. Three dawns. Hold the terraces.", VIEW.w / 2, 158, 22, "#ffe0b0", "center");
  text(ctx, "Height stretches a bow · bamboo hides you · the paddy slows a charge · every raider telegraphs its strike",
    VIEW.w / 2, 196, 17, "#f6ecd7", "center");
  text(ctx, "Choose your battle", VIEW.w / 2, 252, 24, "#ffe9a8", "center", true);
  for (const card of campaignCards()) {
    const map = MAPS[card.mapIndex];
    ctx.save();
    if (hoverIndex === card.mapIndex) { ctx.translate(0, -6); }
    panel(ctx, card.x, card.y, card.w, card.h);
    text(ctx, map.title, card.x + card.w / 2, card.y + 36, 20, INK, "center", true);
    // Miniature map preview.
    const cell = 17, mx = card.x + (card.w - cell * 12) / 2, my = card.y + 52;
    for (let y = 0; y < 9; y++) for (let x = 0; x < 12; x++) {
      ctx.fillStyle = MINI_COLORS[map.terrain[y][x]];
      ctx.fillRect(mx + x * cell + 0.5, my + y * cell + 0.5, cell - 1, cell - 1);
    }
    for (const u of map.units) {
      ctx.fillStyle = u.team === "player" ? "#ffe9a8" : "#e05252";
      ctx.strokeStyle = "#2e2418"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(mx + u.x * cell + cell / 2, my + u.y * cell + cell / 2, 4.6, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    text(ctx, map.objectiveText, card.x + card.w / 2, card.y + 232, 15.5, "#8e2f38", "center", true);
    wrapText(ctx, map.intro, card.x + 22, card.y + 256, card.w - 44, 13.5, "#6b5a3e");
    ctx.restore();
  }
  text(ctx, "Spearman · Archer · Monk · Ronin · Onmyoji — each with a cooldown ability. Click a map to begin.",
    VIEW.w / 2, 692, 17, "#f6ecd7", "center");
  text(ctx, "Mouse + keyboard · sound on first click (M to mute)", VIEW.w / 2, 722, 14.5, "#e8dcc0", "center");
}

function wrapText(ctx, str, x, y, maxW, size, color) {
  ctx.font = `${size}px Georgia, serif`;
  const words = str.split(" ");
  let line = "", ly = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxW) {
      text(ctx, line, x, ly, size, color); line = word; ly += size + 4;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) text(ctx, line, x, ly, size, color);
}

export function resultButtons(state) {
  const hasNext = state.result === "victory" && state.mapIndex < MAPS.length - 1;
  const buttons = [];
  if (hasNext) buttons.push({ id: "next", label: "Next Dawn ▸", x: 440, y: 540, w: 190, h: 52, gold: true });
  buttons.push({ id: "replay", label: "↻ Replay", x: hasNext ? 650 : 440, y: 540, w: 190, h: 52 });
  buttons.push({ id: "campaign", label: "Campaign", x: hasNext ? 860 : 650, y: 540, w: 190, h: 52 });
  if (!hasNext) buttons[1].x = 860;
  return buttons;
}

export function drawResult(ctx, state, time) {
  const victory = state.result === "victory";
  ctx.fillStyle = victory ? "rgba(43,58,40,0.5)" : "rgba(40,24,28,0.55)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 340, 170, 600, 440);
  text(ctx, victory ? "☀ DAWN IS OURS" : "THE MIST TAKES THE TERRACES", VIEW.w / 2, 248, 40,
    victory ? "#33513c" : "#8e2f38", "center", true);
  text(ctx, victory ? `${state.map.title} — held in ${state.turn} turns.`
    : "The vanguard falls, but the terraces remember.", VIEW.w / 2, 288, 18, "#6b5a3e", "center");
  const survivors = living(state, "player");
  survivors.forEach((unit, i) => {
    const cx = VIEW.w / 2 + (i - (survivors.length - 1) / 2) * 92;
    drawUnitFigure(ctx, unit, cx, 372, 1.6, time);
    text(ctx, unit.name, cx, 420, 15, INK, "center", true);
    text(ctx, `${unit.hp} HP`, cx, 440, 13.5, "#6b5a3e", "center");
  });
  const s = state.stats;
  text(ctx, `Damage dealt ${s.dealt} · taken ${s.taken} · raiders felled ${s.ko} · healing ${s.healed}`,
    VIEW.w / 2, 492, 17, INK, "center", true);
  for (const b of resultButtons(state)) drawButton(ctx, b);
}
