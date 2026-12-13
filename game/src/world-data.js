// Verdant Vanguard — world data: unit classes, terrain rules and the three
// campaign maps across the dawn terraces. Pure data, no logic.

export const GRID_W = 12;
export const GRID_H = 9;

export const TERRAIN = {
  ".": { name: "Terrace Grass", cost: 1, evade: 0,  def: 0, passable: true },
  "~": { name: "Flooded Paddy", cost: 2, evade: -10, def: 0, passable: true },
  "b": { name: "Bamboo Grove",  cost: 2, evade: 25, def: 1, passable: true },
  "#": { name: "Mossy Boulder", cost: 99, evade: 0, def: 0, passable: false },
  "=": { name: "Wooden Bridge", cost: 1, evade: 0,  def: 0, passable: true },
  "r": { name: "Mountain River", cost: 99, evade: 0, def: 0, passable: false },
  "s": { name: "Dawn Shrine",   cost: 1, evade: 10, def: 2, passable: true },
  "f": { name: "Pine Shade",    cost: 2, evade: 20, def: 1, passable: true },
};

// speed drives the turn-order ribbon; range is [min, max] in Manhattan tiles.
export const CLASSES = {
  spearman: { label: "Spearman", hp: 27, move: 4, atk: 9,  def: 4, range: [1, 1], speed: 6, crit: 10,
    ability: { name: "Piercing Thrust", cd: 3, kind: "line", desc: "Strike through 2 tiles in a line, ignoring cover." },
    robe: "#2e6f5e", trim: "#f2c14e", skin: "#f0c297", hair: "#26303a" },
  archer:   { label: "Archer",   hp: 19, move: 4, atk: 8,  def: 2, range: [2, 3], speed: 8, crit: 15,
    ability: { name: "Long Shot", cd: 3, kind: "longshot", desc: "Range 5 shot, +40% crit. High ground extends it." },
    robe: "#7a4a2b", trim: "#a8d08d", skin: "#e8b088", hair: "#4a2c17" },
  monk:     { label: "Monk",     hp: 21, move: 4, atk: 5,  def: 3, range: [1, 1], speed: 7, crit: 5,
    ability: { name: "Mend", cd: 2, kind: "heal", desc: "Restore 13 HP to an ally within 2 tiles." },
    robe: "#d97b29", trim: "#f7e3b0", skin: "#c98a5a", hair: "#1d1d1d" },
  ronin:    { label: "Ronin",    hp: 23, move: 5, atk: 10, def: 3, range: [1, 1], speed: 9, crit: 30,
    ability: { name: "Iaido", cd: 3, kind: "iaido", desc: "A guaranteed-critical draw strike." },
    robe: "#3b3f6b", trim: "#d64545", skin: "#f0c297", hair: "#14161f" },
  onmyoji:  { label: "Onmyoji",  hp: 17, move: 4, atk: 9,  def: 1, range: [1, 2], speed: 5, crit: 10,
    ability: { name: "Starfall", cd: 4, kind: "aoe", desc: "Rain starfire on a 3x3 area within range 3." },
    robe: "#e8e2d4", trim: "#8e44ad", skin: "#f5d3ae", hair: "#2c2137" },
  raider:   { label: "Raider",   hp: 22, move: 4, atk: 8,  def: 2, range: [1, 1], speed: 6, crit: 10,
    robe: "#5a2e35", trim: "#c9a227", skin: "#d99e73", hair: "#201418" },
  bowman:   { label: "Bowman",   hp: 17, move: 4, atk: 7,  def: 1, range: [2, 3], speed: 7, crit: 10,
    robe: "#4a3a52", trim: "#9b8ec4", skin: "#d99e73", hair: "#201418" },
  brute:    { label: "Brute",    hp: 34, move: 3, atk: 11, def: 5, range: [1, 1], speed: 3, crit: 5,
    robe: "#3d3d3d", trim: "#b03a2e", skin: "#b97f56", hair: "#111111" },
  hexer:    { label: "Hexer",    hp: 16, move: 4, atk: 9,  def: 1, range: [1, 2], speed: 5, crit: 10,
    robe: "#2b2135", trim: "#58c7b8", skin: "#e3c39a", hair: "#0f0f14" },
  wolf:     { label: "War Wolf", hp: 18, move: 6, atk: 7,  def: 1, range: [1, 1], speed: 10, crit: 15,
    robe: "#6b6f76", trim: "#3a3f47", skin: "#8a8f98", hair: "#565b63" },
};

const P = (cls, name, x, y) => ({ cls, name, x, y, team: "player" });
const E = (cls, name, x, y) => ({ cls, name, x, y, team: "enemy" });

export const MAPS = [
  {
    id: "terraces", title: "I. Dawn on the Terraces", objective: "defeat",
    objectiveText: "Defeat every raider on the terraces",
    intro: "Raiders slipped down the flooded steps at first light. Hold the high terraces — height is range, and range is life.",
    terrain: [
      "....bb...f..",
      "..~~....b...",
      ".~~~~..#....",
      "..~~....bb..",
      ".....#......",
      ".bb....~~...",
      "....f.~~~~..",
      "..#...~~.b..",
      "......b.....",
    ],
    elevation: [
      "221100001122",
      "221100001111",
      "111000001110",
      "110000000011",
      "100000000001",
      "110000000011",
      "111000000110",
      "111100001111",
      "221100001122",
    ],
    units: [
      P("spearman", "Bram", 2, 4), P("archer", "Sinta", 1, 3), P("monk", "Wira", 1, 5),
      P("ronin", "Kaito", 3, 5), P("onmyoji", "Ayu", 2, 6),
      E("raider", "Ghor", 9, 3), E("bowman", "Vex", 10, 2), E("raider", "Marn", 8, 5),
      E("wolf", "Fang", 9, 6), E("hexer", "Sable", 10, 5), E("brute", "Udo", 10, 4),
    ],
  },
  {
    id: "ford", title: "II. The Bamboo Ford", objective: "survive", surviveTurns: 6,
    objectiveText: "Survive 6 turns at the ford",
    intro: "The river is up and the only crossing is the old plank bridge. Bamboo hides a bowman; the paddy slows a charge. Endure.",
    terrain: [
      "...bbrrbb...",
      "..bb.rr..b..",
      ".f...rr...f.",
      "....~rr~....",
      "..b..==..b..",
      "....~rr~....",
      ".f...rr...f.",
      "..bb.rr..b..",
      "...bbrrbb...",
    ],
    elevation: [
      "110011001100",
      "110011001100",
      "100011000100",
      "000011000000",
      "000000000000",
      "000011000000",
      "100011000100",
      "110011001100",
      "110011001100",
    ],
    units: [
      P("spearman", "Bram", 4, 4), P("archer", "Sinta", 3, 3), P("monk", "Wira", 3, 5),
      P("ronin", "Kaito", 4, 6), P("onmyoji", "Ayu", 2, 4),
      E("raider", "Ghor", 8, 3), E("bowman", "Vex", 9, 2), E("wolf", "Fang", 8, 5),
      E("raider", "Marn", 9, 6), E("hexer", "Sable", 10, 4), E("brute", "Udo", 9, 4),
    ],
    reinforcements: [
      { turn: 3, units: [E("wolf", "Rook", 11, 1), E("raider", "Tarn", 11, 7)] },
    ],
  },
  {
    id: "shrine", title: "III. Shrine of First Light", objective: "seize",
    objectiveText: "Seize the Dawn Shrine (stand on it, press Seize)",
    intro: "Above the mist the shrine bell waits. Climb the terraces, break the hexer's guard, and ring in the morning.",
    terrain: [
      ".....ss.....",
      "....b..b....",
      "..f..##..f..",
      "....b..b....",
      ".~~......~~.",
      ".~~~~..~~~~.",
      "..b......b..",
      "....f..f....",
      ".....bb.....",
    ],
    elevation: [
      "001122221100",
      "001122221100",
      "011111111110",
      "011100001110",
      "110000000011",
      "110000000011",
      "111000000111",
      "111100001111",
      "221100001122",
    ],
    units: [
      P("spearman", "Bram", 5, 7), P("archer", "Sinta", 4, 8), P("monk", "Wira", 6, 8),
      P("ronin", "Kaito", 7, 7), P("onmyoji", "Ayu", 5, 8),
      E("hexer", "Sable", 6, 2), E("brute", "Udo", 5, 2), E("bowman", "Vex", 3, 3),
      E("bowman", "Ilya", 8, 3), E("raider", "Ghor", 4, 5), E("raider", "Marn", 7, 5),
      E("wolf", "Fang", 6, 4),
    ],
  },
];
