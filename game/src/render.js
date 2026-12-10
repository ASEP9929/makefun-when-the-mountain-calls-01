// render.js — draws the whole game on one canvas: the map, the HUD panel,
// the tactical-choice strip, and the title / help / inventory / end screens.
// One job: turn game state into pixels. It never changes state.

import { MAP_W, MAP_H, REGION_NAMES, regionOf } from './world.js';
import { ENEMY_DEFS } from './enemies.js';
import { QUEST_TEXT } from './quest.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
const CELL_W = 16;
const CELL_H = 20;
const MAP_X = 16;
const MAP_Y = 48;
const PANEL_X = 992;
const PANEL_W = 272;

const COLORS = {
  bg: '#14141a',
  panel: '#1c1c26',
  line: '#3a3a4a',
  title: '#ffd75e',
  accent: '#7ec8e0',
  dim: '#6a6a72',
  text: '#d8d8c8',
  floor: '#77776a',
  floorDim: '#33333c',
  wall: '#cfcfae',
  rock: '#8a8a7a',
  pine: '#5da860',
  rubble: '#7a6a4a',
  chasm: '#4a7a9a',
  trail: '#e0c060',
  shrine: '#d8b0e0',
  relic: '#ffd700',
  clue: '#a0d8e0',
  mapLead: '#c8b090',
  fallen: '#a06040',
  player: '#ffe95e',
  hermit: '#e0a0c0',
};

const ITEM_COLORS = {
  torch: '#ffb840',
  rope: '#c89060',
  ward: '#70e0d0',
  boots: '#b0b0b0',
  potion: '#e05050',
  scroll: '#ff9030',
};

const ITEM_LABELS = {
  torch: 'Torch',
  rope: 'Rope',
  ward: 'Ward charm',
  boots: 'Sturdy boots',
  potion: 'Potion',
  scroll: 'Ember scroll',
};

export function sightRadius(state) {
  let r = 8;
  const hazard = state.world.hazards.dark;
  if (state.region === hazard && !state.inventory.includes('torch')) r = 2;
  if (state.woke) r -= 1;
  return Math.max(2, r);
}

function tileColor(ch) {
  switch (ch) {
    case '#': return COLORS.wall;
    case '^': return COLORS.rock;
    case 'Y': return COLORS.pine;
    case ',': return COLORS.rubble;
    case '~': return COLORS.chasm;
    case 'T': return COLORS.trail;
    case 'S': return COLORS.shrine;
    case '*': return COLORS.relic;
    case 'i': return COLORS.clue;
    case 'm': return COLORS.mapLead;
    case 'X': return COLORS.fallen;
    default: return COLORS.floor;
  }
}

export function drawGame(ctx, state) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Top bar.
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(0, 0, VIEW_W, 40);
  ctx.fillStyle = COLORS.line;
  ctx.fillRect(0, 40, VIEW_W, 1);
  ctx.font = 'bold 20px "Courier New", monospace';
  ctx.fillStyle = COLORS.title;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', 16, 9);
  ctx.font = '14px "Courier New", monospace';
  ctx.fillStyle = COLORS.accent;
  ctx.textAlign = 'right';
  ctx.fillText(`SEED ${state.seed}   REGION ${state.region} of 9`, VIEW_W - 16, 12);
  ctx.textAlign = 'left';

  drawMap(ctx, state);
  drawPanel(ctx, state);
  drawBottom(ctx, state);

  if (state.mode === 'title') drawTitle(ctx, state);
  if (state.showHelp) drawHelp(ctx, state);
  if (state.showInventory) drawInventory(ctx, state);
  if (state.mode === 'dead' || state.mode === 'won') drawEnd(ctx, state);
}

function drawMap(ctx, state) {
  const world = state.world;
  const radius = sightRadius(state);
  const px = state.player.x;
  const py = state.player.y;
  ctx.font = '16px "Courier New", monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const d = Math.max(Math.abs(x - px), Math.abs(y - py));
      const visible = d <= radius;
      const key = `${x},${y}`;
      if (visible) state.seen.add(key);
      const seen = state.seen.has(key);
      if (!visible && !seen) continue;
      const ch = world.grid[y][x];
      ctx.fillStyle = visible ? tileColor(ch) : COLORS.floorDim;
      ctx.fillText(ch, MAP_X + x * CELL_W, MAP_Y + y * CELL_H);
    }
  }

  // Region numbers, dim, at each region's top-left corner.
  ctx.fillStyle = '#4a4a55';
  for (let id = 1; id <= 9; id++) {
    const col = (id - 1) % 3;
    const row = Math.floor((id - 1) / 3);
    const x = col === 0 ? 1 : col === 1 ? 21 : 41;
    const y = row === 0 ? 1 : row === 1 ? 9 : 17;
    ctx.fillText(String(id), MAP_X + x * CELL_W, MAP_Y + y * CELL_H);
  }

  // Ground items.
  for (const item of state.items) {
    const d = Math.max(Math.abs(item.x - px), Math.abs(item.y - py));
    if (d > radius && !state.seen.has(`${item.x},${item.y}`)) continue;
    ctx.fillStyle = d <= radius ? ITEM_COLORS[item.kind] : COLORS.floorDim;
    ctx.fillText(item.glyph, MAP_X + item.x * CELL_W, MAP_Y + item.y * CELL_H);
  }

  // The hermit (friendly, never moves).
  {
    const h = world.hermitPos;
    const d = Math.max(Math.abs(h.x - px), Math.abs(h.y - py));
    if (d <= radius) {
      ctx.fillStyle = COLORS.hermit;
      ctx.fillText('h', MAP_X + h.x * CELL_W, MAP_Y + h.y * CELL_H);
    }
  }

  // Enemies.
  for (const e of state.enemies) {
    const d = Math.max(Math.abs(e.x - px), Math.abs(e.y - py));
    if (d > radius) continue;
    const def = ENEMY_DEFS[e.kind];
    ctx.fillStyle = def.color;
    ctx.font = 'bold 16px "Courier New", monospace';
    ctx.fillText(def.glyph, MAP_X + e.x * CELL_W, MAP_Y + e.y * CELL_H);
    ctx.font = '16px "Courier New", monospace';
  }

  // The adventurer.
  ctx.fillStyle = COLORS.player;
  ctx.font = 'bold 16px "Courier New", monospace';
  ctx.fillText('@', MAP_X + px * CELL_W, MAP_Y + py * CELL_H);
  ctx.font = '16px "Courier New", monospace';
}

function drawPanel(ctx, state) {
  const world = state.world;
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(PANEL_X, 48, PANEL_W, 732);
  ctx.fillStyle = COLORS.line;
  ctx.fillRect(PANEL_X, 48, 1, 732);
  let y = 60;
  const x = PANEL_X + 12;
  const w = PANEL_W - 24;

  const section = (label) => {
    ctx.font = 'bold 13px "Courier New", monospace';
    ctx.fillStyle = COLORS.accent;
    ctx.fillText(label, x, y);
    y += 18;
    ctx.fillStyle = COLORS.line;
    ctx.fillRect(x, y - 4, w, 1);
  };
  const line = (text, color = COLORS.text, font = '13px "Courier New", monospace') => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    y += 17;
  };
  const wrap = (text, color = COLORS.text) => {
    // Simple word wrap for the panel width (about 32 chars at 13px).
    const words = text.split(' ');
    let cur = '';
    for (const word of words) {
      if ((cur + ' ' + word).trim().length > 32) {
        line(cur.trim(), color);
        cur = word;
      } else {
        cur = cur === '' ? word : `${cur} ${word}`;
      }
    }
    if (cur !== '') line(cur.trim(), color);
  };

  section('SEED');
  line(`Seed ${state.seed}`);
  y += 4;
  section('REGION');
  line(`${state.region} of 9 — ${REGION_NAMES[state.region]}`);
  line(`Visited ${state.visited.size} of 9 regions`, COLORS.dim);
  y += 4;
  section('QUEST');
  wrap(QUEST_TEXT[state.world.questType].name, COLORS.title);
  if (state.questDone) {
    line('DONE — head home!', '#7ed07e');
  } else if (state.clueFound) {
    line(`Target: REGION ${state.world.targetRegion}`, '#7ed07e');
  } else {
    line('Target: unknown.', COLORS.dim);
    line('Find the inscription.', COLORS.dim);
  }
  y += 4;
  section('CLUE');
  if (state.clueFound) {
    wrap(`TRUE: region ${state.world.targetRegion}.`, '#7ed07e');
  } else {
    line('— not found yet —', COLORS.dim);
  }
  for (const lead of state.leads) wrap(lead, '#c8a060');
  y += 4;
  section('GEAR');
  for (const kind of ['torch', 'rope', 'ward', 'boots']) {
    const has = state.inventory.includes(kind);
    line(`${has ? '[x]' : '[ ]'} ${ITEM_LABELS[kind]}`, has ? COLORS.text : COLORS.dim);
  }
  line(`Potions: ${countKind(state, 'potion')}   Scrolls: ${countKind(state, 'scroll')}`);
  line(`Stones: ${state.stones}`);
  y += 4;
  section('YOU');
  const hp = state.player.hp;
  const maxHp = state.player.maxHp;
  line(`HP ${hp}/${maxHp} ${'♥'.repeat(Math.max(0, hp))}${'·'.repeat(Math.max(0, maxHp - hp))}`, hp <= 6 ? '#e05050' : COLORS.text);
  line(`Turns ${state.turns}`);
  y += 4;
  section('LOG');
  const log = state.log.slice(-8);
  for (const entry of log) wrap(entry, COLORS.dim);
}

function countKind(state, kind) {
  return state.inventory.filter((k) => k === kind).length;
}

function adjacentEnemies(state) {
  return state.enemies
    .filter((e) => Math.max(Math.abs(e.x - state.player.x), Math.abs(e.y - state.player.y)) <= 2)
    .sort((a, b) => ENEMY_DEFS[b.kind].dmg - ENEMY_DEFS[a.kind].dmg);
}

function drawBottom(ctx, state) {
  let y = 566;
  const x = 16;
  ctx.font = '13px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // Tactical choice strip: the first-place measure must be readable here.
  const near = adjacentEnemies(state);
  if (state.mode === 'play' && near.length > 0) {
    const def = ENEMY_DEFS[near[0].kind];
    ctx.fillStyle = '#241a10';
    ctx.fillRect(x, y, 960, 84);
    ctx.fillStyle = '#8a6a30';
    ctx.fillRect(x, y, 960, 1);
    ctx.fillRect(x, y + 83, 960, 1);
    ctx.fillStyle = COLORS.title;
    ctx.font = 'bold 13px "Courier New", monospace';
    ctx.fillText(`TACTICAL CHOICE — a ${def.name} is close:`, x + 8, y + 6);
    ctx.font = '13px "Courier New", monospace';
    ctx.fillStyle = COLORS.text;
    ctx.fillText('Bump it: fight here at the choke point.', x + 8, y + 26);
    ctx.fillText(state.stones > 0 ? 't + direction: throw a stone, lure it away.' : 'No stones left to throw.', x + 8, y + 43);
    ctx.fillText('. : wait it out.   u : potion (heal 6).   Step back: retreat.', x + 8, y + 60);
    y += 96;
  } else if (state.mode === 'play' && state.woke) {
    ctx.fillStyle = '#2a1018';
    ctx.fillRect(x, y, 960, 30);
    ctx.fillStyle = '#e05050';
    ctx.font = 'bold 13px "Courier New", monospace';
    ctx.fillText('THE MOUNTAIN HAS CHANGED — rockfall seals old doors, a shortcut opens, horrors wake. Get home!', x + 8, y + 8);
    y += 42;
  } else {
    y += 12;
  }

  ctx.fillStyle = COLORS.dim;
  ctx.font = '13px "Courier New", monospace';
  ctx.fillText('Move: arrows / WASD / hjkl    . wait    g pick up / act    t throw stone    u potion    i inventory    ? help', x, y);
  y += 20;
  ctx.fillText('@ you   b bat   w wolf   G guardian   B beast   H horror   h hermit   ! torch   & rope   o ward   = boots   + potion   ? scroll', x, y);
  y += 20;
  ctx.fillStyle = '#8a8a7a';
  ctx.fillText('Original ASCII art by ASEP9929 — no external assets. A game of the mountain, made for make.fun.', x, y);
}

function dimScreen(ctx) {
  ctx.fillStyle = 'rgba(10, 10, 16, 0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function panelBox(ctx, x, y, w, h) {
  ctx.fillStyle = '#1e1e28';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = COLORS.title;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.lineWidth = 1;
}

function drawTitle(ctx, state) {
  dimScreen(ctx);
  const x = 190;
  const y = 90;
  const w = 900;
  const h = 600;
  panelBox(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = COLORS.accent;
  ctx.font = '16px "Courier New", monospace';
  const art = [
    '          /\\',
    '         /  \\      /\\',
    '        / /\\ \\    /  \\',
    '       / /  \\ \\  / /\\ \\',
    '      /_/    \\_\\/ /  \\_\\',
    '     ______________________',
  ];
  let ay = y + 24;
  for (const row of art) {
    ctx.fillText(row, x + w / 2, ay);
    ay += 20;
  }
  ctx.fillStyle = COLORS.title;
  ctx.font = 'bold 34px "Courier New", monospace';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', x + w / 2, ay + 8);
  ctx.fillStyle = COLORS.text;
  ctx.font = '16px "Courier New", monospace';
  ctx.fillText('An ASCII roguelike in nine regions', x + w / 2, ay + 56);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '14px "Courier New", monospace';
  const intro = QUEST_TEXT[state.world.questType].intro;
  ctx.fillText(intro, x + w / 2, ay + 92);
  ctx.fillText(`Seed ${state.seed}  ·  Quest: ${QUEST_TEXT[state.world.questType].name}`, x + w / 2, ay + 118);
  ctx.fillText('Find the true clue. Mind your gear. Come home alive.', x + w / 2, ay + 144);
  ctx.fillStyle = COLORS.text;
  ctx.fillText('Arrows / WASD to move  ·  . wait  ·  g pick up  ·  t throw  ·  u potion  ·  ? help', x + w / 2, ay + 190);
  ctx.fillStyle = COLORS.title;
  ctx.font = 'bold 16px "Courier New", monospace';
  ctx.fillText('— press any key to begin —', x + w / 2, ay + 232);
  ctx.fillStyle = '#8a8a7a';
  ctx.font = '13px "Courier New", monospace';
  ctx.fillText('Original ASCII art by ASEP9929 — no external assets', x + w / 2, ay + 272);
  ctx.textAlign = 'left';
}

function drawHelp(ctx, state) {
  dimScreen(ctx);
  const x = 340;
  const y = 150;
  const w = 600;
  const h = 420;
  panelBox(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = COLORS.title;
  ctx.font = 'bold 18px "Courier New", monospace';
  ctx.fillText('HELP — HOW TO PLAY', x + 24, y + 20);
  ctx.fillStyle = COLORS.text;
  ctx.font = '14px "Courier New", monospace';
  const rows = [
    'Move: arrows, WASD or hjkl (one turn each).',
    '. : wait a turn. Enemies move after you.',
    'g : pick up gear, read the map, break the curse.',
    't then a direction: throw a stone to lure bats',
    '    and wolves away from you.',
    'u : drink a potion (heals 6).',
    'i : inventory.  ? : this help.  r : new mountain.',
    '',
    'Gear gates danger: torch for the dark, rope for',
    'the chasm, ward for cursed ground, boots for rubble.',
    'Bump an enemy to attack it. The guardian never',
    'leaves its door. Finish the quest, then the',
    'mountain changes — find your way home.',
  ];
  let ry = y + 56;
  for (const row of rows) {
    ctx.fillText(row, x + 24, ry);
    ry += 20;
  }
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('Press ? or Esc to close.', x + 24, y + h - 32);
}

function drawInventory(ctx, state) {
  dimScreen(ctx);
  const x = 400;
  const y = 180;
  const w = 480;
  const h = 360;
  panelBox(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = COLORS.title;
  ctx.font = 'bold 18px "Courier New", monospace';
  ctx.fillText('INVENTORY', x + 24, y + 20);
  ctx.fillStyle = COLORS.text;
  ctx.font = '14px "Courier New", monospace';
  let ry = y + 56;
  if (state.inventory.length === 0) {
    ctx.fillText('(empty — the pass provides, if you look)', x + 24, ry);
    ry += 20;
  }
  for (const kind of state.inventory) {
    ctx.fillText(`- ${ITEM_LABELS[kind]}`, x + 24, ry);
    ry += 20;
  }
  ry += 8;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(`Throwing stones: ${state.stones}`, x + 24, ry);
  ry += 20;
  ctx.fillText(`Carry limit: 6 items (${state.inventory.length}/6)`, x + 24, ry);
  ry += 28;
  ctx.fillText('Press i or Esc to close.', x + 24, ry);
}

function drawEnd(ctx, state) {
  dimScreen(ctx);
  const x = 290;
  const y = 150;
  const w = 700;
  const h = 440;
  panelBox(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const won = state.mode === 'won';
  ctx.fillStyle = won ? '#7ed07e' : '#e05050';
  ctx.font = 'bold 36px "Courier New", monospace';
  ctx.fillText(won ? 'YOU MADE IT HOME' : 'THE MOUNTAIN KEEPS YOU', x + w / 2, y + 28);
  ctx.fillStyle = COLORS.text;
  ctx.font = '16px "Courier New", monospace';
  const cause = won
    ? 'The quest is done and the trailhead is behind you.'
    : `Slain by ${state.deathCause || 'the mountain'} on turn ${state.turns}.`;
  ctx.fillText(cause, x + w / 2, y + 92);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '15px "Courier New", monospace';
  const rows = [
    `Turns taken: ${state.turns}`,
    `Regions visited: ${state.visited.size} of 9`,
    `Quest: ${QUEST_TEXT[state.world.questType].name} — ${state.questDone ? 'DONE' : 'left undone'}`,
    `Seed ${state.seed}  ·  Region ${state.region} of 9`,
  ];
  let ry = y + 140;
  for (const row of rows) {
    ctx.fillText(row, x + w / 2, ry);
    ry += 28;
  }
  ctx.fillStyle = COLORS.title;
  ctx.font = 'bold 16px "Courier New", monospace';
  ctx.fillText('Press R for a new mountain.', x + w / 2, y + 300);
  ctx.fillStyle = '#8a8a7a';
  ctx.font = '13px "Courier New", monospace';
  ctx.fillText('Original ASCII art by ASEP9929 — no external assets', x + w / 2, y + 344);
  ctx.textAlign = 'left';
}
