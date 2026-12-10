// enemies.js — the things that live in the pass: their behaviour, their
// movement, and how they fight. One job: enemy AI and combat numbers.

import { walkable } from './world.js';

export const ENEMY_DEFS = {
  bat: { glyph: 'b', name: 'cave bat', hp: 1, dmg: 1, color: '#b8a0d8' },
  wolf: { glyph: 'w', name: 'grey wolf', hp: 3, dmg: 2, color: '#9fb4c8' },
  guardian: { glyph: 'G', name: 'stone guardian', hp: 8, dmg: 3, color: '#d8c890' },
  beast: { glyph: 'B', name: 'the Beast', hp: 12, dmg: 4, color: '#e07050' },
  horror: { glyph: 'H', name: 'woken horror', hp: 4, dmg: 2, color: '#c050c0' },
};

export function enemyDef(kind) {
  return ENEMY_DEFS[kind];
}

// Chebyshev distance; the pass is small, so a straight greedy step is fair.
function dist(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

function losClear(world, ax, ay, bx, by) {
  // A cheap line check: step along the larger axis and stop at a wall.
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
  for (let i = 1; i < steps; i++) {
    const x = Math.round(ax + ((bx - ax) * i) / steps);
    const y = Math.round(ay + ((by - ay) * i) / steps);
    const ch = world.grid[y][x];
    if (ch === '#' || ch === '^' || ch === 'Y' || ch === 'X') return false;
  }
  return true;
}

function occupied(state, x, y) {
  if (state.player.x === x && state.player.y === y) return true;
  return state.enemies.some((e) => e.x === x && e.y === y);
}

// One enemy's turn. Returns a message for the log, or null.
export function enemyTurn(world, state, rng, enemy) {
  const def = ENEMY_DEFS[enemy.kind];
  const p = state.player;
  const d = dist(enemy.x, enemy.y, p.x, p.y);
  const hasTorch = state.inventory.includes('torch');

  // Adjacent: attack instead of moving.
  if (d <= 1) {
    const dmg = def.dmg;
    state.player.hp -= dmg;
    state.lastHarm = `a ${def.name}`;
    return `The ${def.name} hits you for ${dmg}.`;
  }

  let tx = enemy.x;
  let ty = enemy.y;

  if (enemy.kind === 'guardian') {
    return null; // The guardian holds its chokepoint and never moves.
  }

  // A thrown stone lures bats and wolves to where it landed.
  const lure = state.lure;
  if (lure && lure.turns > 0 && (enemy.kind === 'bat' || enemy.kind === 'wolf')) {
    if (dist(enemy.x, enemy.y, lure.x, lure.y) <= 5) {
      tx = stepToward(world, state, enemy, lure.x, lure.y);
      ty = tx.ty;
      tx = tx.tx;
      moveEnemy(world, state, enemy, tx, ty);
      return null;
    }
  }

  if (enemy.kind === 'bat') {
    // Bats swarm and nip, but torchlight scares them off.
    if (hasTorch && d <= 3) {
      const step = stepAway(world, state, enemy, p.x, p.y);
      moveEnemy(world, state, enemy, step.tx, step.ty);
      return null;
    }
    if (d <= 4 && rng.chance(0.6)) {
      const step = stepToward(world, state, enemy, p.x, p.y);
      moveEnemy(world, state, enemy, step.tx, step.ty);
    } else {
      const step = randomStep(world, state, rng, enemy);
      moveEnemy(world, state, enemy, step.tx, step.ty);
    }
    return null;
  }

  if (enemy.kind === 'wolf') {
    // Wolves hunt in packs: they close in when they can see you.
    if (d <= 7 && losClear(world, enemy.x, enemy.y, p.x, p.y)) {
      const step = stepToward(world, state, enemy, p.x, p.y);
      moveEnemy(world, state, enemy, step.tx, step.ty);
    } else if (rng.chance(0.3)) {
      const step = randomStep(world, state, rng, enemy);
      moveEnemy(world, state, enemy, step.tx, step.ty);
    }
    return null;
  }

  // Beast and horror: relentless, they chase what they can sense.
  if (enemy.kind === 'beast' || enemy.kind === 'horror') {
    const range = enemy.kind === 'beast' ? 9 : 8;
    if (d <= range && losClear(world, enemy.x, enemy.y, p.x, p.y)) {
      const step = stepToward(world, state, enemy, p.x, p.y);
      moveEnemy(world, state, enemy, step.tx, step.ty);
    } else if (rng.chance(0.25)) {
      const step = randomStep(world, state, rng, enemy);
      moveEnemy(world, state, enemy, step.tx, step.ty);
    }
    return null;
  }

  return null;
}

function stepToward(world, state, enemy, gx, gy) {
  const dirs = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  let best = { tx: enemy.x, ty: enemy.y };
  let bestD = dist(enemy.x, enemy.y, gx, gy);
  for (const [dx, dy] of dirs) {
    const nx = enemy.x + dx;
    const ny = enemy.y + dy;
    if (!walkable(world, nx, ny, true)) continue;
    if (occupied(state, nx, ny)) continue;
    const nd = dist(nx, ny, gx, gy);
    if (nd < bestD) {
      bestD = nd;
      best = { tx: nx, ty: ny };
    }
  }
  return best;
}

function stepAway(world, state, enemy, gx, gy) {
  const dirs = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  let best = { tx: enemy.x, ty: enemy.y };
  let bestD = dist(enemy.x, enemy.y, gx, gy);
  for (const [dx, dy] of dirs) {
    const nx = enemy.x + dx;
    const ny = enemy.y + dy;
    if (!walkable(world, nx, ny, true)) continue;
    if (occupied(state, nx, ny)) continue;
    const nd = dist(nx, ny, gx, gy);
    if (nd > bestD) {
      bestD = nd;
      best = { tx: nx, ty: ny };
    }
  }
  return best;
}

function randomStep(world, state, rng, enemy) {
  const dirs = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ];
  const shuffled = rng.shuffle(dirs);
  for (const [dx, dy] of shuffled) {
    const nx = enemy.x + dx;
    const ny = enemy.y + dy;
    if (walkable(world, nx, ny, true) && !occupied(state, nx, ny)) {
      return { tx: nx, ty: ny };
    }
  }
  return { tx: enemy.x, ty: enemy.y };
}

function moveEnemy(world, state, enemy, tx, ty) {
  if (tx === enemy.x && ty === enemy.y) return;
  enemy.x = tx;
  enemy.y = ty;
}

// The player's bump attack. Returns the log message.
export function playerAttack(state, enemy) {
  const def = ENEMY_DEFS[enemy.kind];
  const dmg = 2;
  enemy.hp -= dmg;
  if (enemy.hp <= 0) {
    state.enemies = state.enemies.filter((e) => e !== enemy);
    if (enemy.kind === 'beast') {
      state.questDone = true;
      return `You drive out the Beast! The mountain shudders.`;
    }
    return `You slay the ${def.name}.`;
  }
  return `You hit the ${def.name} for ${dmg} (hp ${enemy.hp}).`;
}
