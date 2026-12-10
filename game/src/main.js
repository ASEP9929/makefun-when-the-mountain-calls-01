// main.js — the game itself: state, the turn loop, every player action,
// and the deterministic screenshot scenes. One job: run the game.

import { makeRng } from './random.js';
import { createWorld, regionOf, walkable, MAP_W, MAP_H } from './world.js';
import { enemyTurn, playerAttack, ENEMY_DEFS } from './enemies.js';
import { drawGame, VIEW_W, VIEW_H } from './render.js';
import { handleKey } from './input.js';
import {
  QUEST_TEXT,
  questName,
  clueText,
  hermitText,
  mapText,
  gearAdvice,
  wakeMountain,
} from './quest.js';

const CARRY_LIMIT = 6;

function newGame(seed) {
  const rng = makeRng(seed);
  const world = createWorld(rng, seed);
  const state = {
    seed: String(seed),
    rng,
    world,
    player: { x: world.trailhead.x, y: world.trailhead.y, hp: 20, maxHp: 20 },
    enemies: world.enemies,
    items: world.items,
    inventory: [],
    stones: 3,
    turns: 0,
    visited: new Set([1]),
    region: 1,
    log: [],
    questDone: false,
    woke: false,
    clueFound: false,
    leads: [],
    clueRead: false,
    mapRead: false,
    hermitMet: false,
    mode: 'title',
    showHelp: false,
    showInventory: false,
    throwMode: false,
    lure: null,
    deathCause: null,
    lastHarm: 'the mountain',
    seen: new Set(),
  };
  say(state, `Seed ${seed} — ${questName(world.questType)}.`);
  say(state, QUEST_TEXT[world.questType].intro);
  say(state, 'Find the inscription. It names the true region.');
  return state;
}

function say(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}

function hasGear(state, kind) {
  return state.inventory.includes(kind);
}

function enemyAt(state, x, y) {
  return state.enemies.find((e) => e.x === x && e.y === y);
}

function itemAt(state, x, y) {
  return state.items.find((i) => i.x === x && i.y === y);
}

function openFloorNear(state, x, y) {
  for (let r = 1; r < 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 1 || ny < 1 || nx >= MAP_W - 1 || ny >= MAP_H - 1) continue;
        const ch = state.world.grid[ny][nx];
        if ((ch === '.' || ch === ',') && !enemyAt(state, nx, ny)) return { x: nx, y: ny };
      }
    }
  }
  return { x, y };
}

function endTurn(state) {
  state.turns++;
  // Enemies act.
  const messages = [];
  for (const enemy of state.enemies.slice()) {
    const msg = enemyTurn(state.world, state, state.rng, enemy);
    if (msg) messages.push(msg);
  }
  for (const msg of messages.slice(0, 2)) say(state, msg);
  // Cursed ground gnaws without a ward.
  if (state.world.hazards.cursed === state.region && !hasGear(state, 'ward')) {
    state.player.hp -= 1;
    state.lastHarm = 'the curse';
    say(state, 'The cursed ground gnaws at you (-1 HP).');
  }
  // A thrown stone's lure fades.
  if (state.lure) {
    state.lure.turns--;
    if (state.lure.turns <= 0) state.lure = null;
  }
  checkDeath(state);
}

function checkDeath(state) {
  if (state.player.hp <= 0 && state.mode === 'play') {
    state.player.hp = 0;
    state.mode = 'dead';
    state.deathCause = state.lastHarm;
    say(state, `You die. The mountain keeps you.`);
  }
}

function checkVictory(state) {
  const t = state.world.trailhead;
  if (state.questDone && state.player.x === t.x && state.player.y === t.y && state.mode === 'play') {
    state.mode = 'won';
    say(state, 'You made it home. The mountain lets you go.');
  }
}

function afterMove(state, steppedOnRubble) {
  state.region = regionOf(state.player.x, state.player.y);
  state.visited.add(state.region);
  const ch = state.world.grid[state.player.y][state.player.x];
  if (ch === 'i' && !state.clueRead) {
    state.clueRead = true;
    state.clueFound = true;
    say(state, clueText(state.world));
  }
  if (ch === 'm' && !state.mapRead) {
    state.mapRead = true;
    const text = mapText(state.world);
    state.leads.push(`Torn map: region ${state.world.mapRegion}?`);
    say(state, text);
  }
  checkVictory(state);
  endTurn(state);
  // Rubble without boots: you stumble, and everything moves again.
  if (steppedOnRubble && !hasGear(state, 'boots') && state.mode === 'play') {
    say(state, 'You stumble on the rubble — everything moves again!');
    const messages = [];
    for (const enemy of state.enemies.slice()) {
      const msg = enemyTurn(state.world, state, state.rng, enemy);
      if (msg) messages.push(msg);
    }
    for (const msg of messages.slice(0, 2)) say(state, msg);
    checkDeath(state);
  }
}

function doMove(state, dx, dy) {
  const nx = state.player.x + dx;
  const ny = state.player.y + dy;
  // The hermit: bumping him makes him talk, never a fight.
  const h = state.world.hermitPos;
  if (nx === h.x && ny === h.y) {
    if (!state.hermitMet) {
      state.hermitMet = true;
      const text = hermitText(state.world);
      state.leads.push(`Hermit: region ${state.world.hermitRegion}?`);
      say(state, text);
    } else {
      say(state, 'The hermit only shrugs this time.');
    }
    endTurn(state);
    return;
  }
  const foe = enemyAt(state, nx, ny);
  if (foe) {
    say(state, playerAttack(state, foe));
    if (state.questDone && !state.woke) wake(state);
    endTurn(state);
    return;
  }
  if (!walkable(state.world, nx, ny, hasGear(state, 'rope'))) {
    const ch = state.world.grid[ny] ? state.world.grid[ny][nx] : '#';
    if (ch === '~') say(state, 'The chasm yawns below — you need a rope to cross.');
    else if (ch === 'X') say(state, 'Fallen rock blocks the way. The mountain has changed.');
    else say(state, 'No way through there.');
    render(state);
    return;
  }
  const steppedOnRubble = state.world.grid[ny][nx] === ',';
  state.player.x = nx;
  state.player.y = ny;
  afterMove(state, steppedOnRubble);
}

function wake(state) {
  state.woke = true;
  const changes = wakeMountain(state.world, state.rng, state);
  say(state, 'THE MOUNTAIN WAKES — the pass has changed!');
  for (const c of changes) say(state, c);
}

function doAct(state) {
  const p = state.player;
  const ch = state.world.grid[p.y][p.x];
  const item = itemAt(state, p.x, p.y);
  // The relic, lying where the clue said.
  if (ch === '*' && state.world.questType === 'relic') {
    state.world.grid[p.y][p.x] = '.';
    state.questDone = true;
    say(state, 'You lift the golden relic. It is warm as a coal.');
    wake(state);
    endTurn(state);
    return;
  }
  // The shrine: break the curse here. Without a ward it bites.
  const nearShrine =
    ch === 'S' ||
    [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ].some(([dx, dy]) => state.world.grid[p.y + dy] && state.world.grid[p.y + dy][p.x + dx] === 'S');
  if (nearShrine && state.world.questType === 'curse' && !state.questDone) {
    if (!hasGear(state, 'ward')) {
      state.player.hp -= 5;
      state.lastHarm = 'the shrine curse';
      say(state, 'The shrine sears you (-5 HP) — no ward to shield you.');
    } else {
      say(state, 'Your ward flares. The curse breaks clean.');
    }
    state.questDone = true;
    const s = state.world.questPos;
    state.world.grid[s.y][s.x] = '.';
    wake(state);
    endTurn(state);
    return;
  }
  if (item) {
    if (state.inventory.length >= CARRY_LIMIT) {
      say(state, `Your pack is full (${CARRY_LIMIT}) — drop the thought, not the gear.`);
      render(state);
      return;
    }
    state.items = state.items.filter((i) => i !== item);
    state.inventory.push(item.kind);
    say(state, `Picked up: ${item.kind}. ${gearAdvice(item.kind)}`);
    endTurn(state);
    return;
  }
  if (ch === 'i' && !state.clueRead) {
    state.clueRead = true;
    state.clueFound = true;
    say(state, clueText(state.world));
    endTurn(state);
    return;
  }
  say(state, 'Nothing to do here.');
  render(state);
}

function doThrowAt(state, dx, dy) {
  if (state.stones <= 0) {
    say(state, 'No stones left to throw.');
    state.throwMode = false;
    render(state);
    return;
  }
  state.stones--;
  state.throwMode = false;
  let lx = state.player.x;
  let ly = state.player.y;
  for (let step = 0; step < 3; step++) {
    const nx = lx + dx;
    const ny = ly + dy;
    if (!walkable(state.world, nx, ny, true)) break;
    lx = nx;
    ly = ny;
  }
  state.lure = { x: lx, y: ly, turns: 3 };
  say(state, `You throw a stone — it clatters at (${lx}, ${ly}). Something turns toward it.`);
  endTurn(state);
}

function doPotion(state) {
  const idx = state.inventory.indexOf('potion');
  if (idx < 0) {
    say(state, 'No potion in your pack.');
    render(state);
    return;
  }
  state.inventory.splice(idx, 1);
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + 6);
  say(state, 'You drink a potion (+6 HP). Warmth spreads.');
  endTurn(state);
}

// ---------------------------------------------------------------- boot

let state = null;
let ctx = null;

function render(st) {
  drawGame(ctx, st || state);
}

function apiFor() {
  return {
    start() {
      state.mode = 'play';
      say(state, 'You step onto the trail. The mountain is listening.');
      render();
    },
    move(dx, dy) {
      if (state.mode !== 'play') return;
      doMove(state, dx, dy);
      render();
    },
    wait() {
      if (state.mode !== 'play') return;
      say(state, 'You wait, breath held.');
      endTurn(state);
      render();
    },
    act() {
      if (state.mode !== 'play') return;
      doAct(state);
      render();
    },
    beginThrow() {
      if (state.mode !== 'play') return;
      if (state.stones <= 0) {
        say(state, 'No stones left to throw.');
        render();
        return;
      }
      state.throwMode = true;
      say(state, 'Throw where? Press a direction key (Esc to cancel).');
      render();
    },
    throwAt(dx, dy) {
      if (state.mode !== 'play') return;
      doThrowAt(state, dx, dy);
      render();
    },
    cancelThrow() {
      state.throwMode = false;
      say(state, 'You pocket the stone.');
      render();
    },
    potion() {
      if (state.mode !== 'play') return;
      doPotion(state);
      render();
    },
    toggleInventory() {
      state.showInventory = !state.showInventory;
      state.showHelp = false;
      render();
    },
    toggleHelp() {
      state.showHelp = !state.showHelp;
      state.showInventory = false;
      render();
    },
    closeOverlays() {
      state.showHelp = false;
      state.showInventory = false;
      render();
    },
    restart() {
      const seed = String(Math.floor(Math.random() * 90000) + 1000);
      state = newGame(seed);
      render();
    },
  };
}

function setupShot(state, shot) {
  if (shot === 'start') {
    state.mode = 'title';
    return;
  }
  // A mid/late-game scene: the adventurer has explored the pass, so the
  // whole map is remembered (dim) with the bright sight radius around @.
  const revealMap = () => {
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) state.seen.add(`${x},${y}`);
    }
  };
  const questDoneLine = () => {
    if (state.world.questType === 'relic') return 'The golden relic is yours. The quest is done.';
    if (state.world.questType === 'curse') return 'The curse breaks. The quest is done.';
    return 'The Beast is driven out. The quest is done.';
  };
  // An open floor tile at Chebyshev distance d from (x, y).
  const openFloorAtDist = (x, y, d) => {
    for (let dy = -d; dy <= d; dy++) {
      for (let dx = -d; dx <= d; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 1 || ny < 1 || nx >= MAP_W - 1 || ny >= MAP_H - 1) continue;
        const ch = state.world.grid[ny][nx];
        if ((ch === '.' || ch === ',') && !enemyAt(state, nx, ny)) return { x: nx, y: ny };
      }
    }
    return openFloorNear(state, x, y);
  };
  state.mode = 'play';
  if (shot === 'play') {
    // An ordinary encounter, mid-fight, with a real choice on screen.
    state.inventory = ['torch', 'potion'];
    state.stones = 3;
    state.turns = 23;
    state.visited = new Set([1, 2, 3]);
    const wolf = state.enemies.find((e) => e.kind === 'wolf');
    const bat = state.enemies.find((e) => e.kind === 'bat');
    if (wolf) {
      const spot = openFloorNear(state, wolf.x, wolf.y);
      state.player.x = spot.x;
      state.player.y = spot.y;
      state.region = regionOf(spot.x, spot.y);
      state.visited.add(state.region);
    }
    if (bat) {
      // The bat circles a little further off; the wolf is the close threat.
      const near = openFloorAtDist(state.player.x, state.player.y, 3);
      bat.x = near.x;
      bat.y = near.y;
    }
    state.log = [
      clueText(state.world),
      'A grey wolf blocks the path — it hunts in a pack.',
      'Your torch keeps the bats at bay. The wolf is not scared.',
      'TACTICS: fight at this choke point, lure it with a stone, or wait it out.',
    ];
    state.clueFound = true;
    state.clueRead = true;
    revealMap();
    return;
  }
  if (shot === 'return') {
    // The quest is done; the mountain has changed; the way home is different.
    state.questDone = true;
    state.inventory = ['torch', 'rope', 'ward'];
    state.stones = 2;
    state.turns = 64;
    state.visited = new Set([1, 2, 3, 4, 5, 6, 7]);
    wake(state);
    // Stand by the rockfall so the change is visible, horror at your heels.
    let rock = null;
    for (let y = 0; y < MAP_H && !rock; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (state.world.grid[y][x] === 'X') {
          rock = { x, y };
          break;
        }
      }
    }
    if (rock) {
      const spot = openFloorNear(state, rock.x, rock.y);
      state.player.x = spot.x;
      state.player.y = spot.y;
      state.region = regionOf(spot.x, spot.y);
      const horror = state.enemies.find((e) => e.kind === 'horror');
      if (horror) {
        const hSpot = openFloorAtDist(state.player.x, state.player.y, 2);
        horror.x = hSpot.x;
        horror.y = hSpot.y;
      }
    }
    state.log = [
      questDoneLine(),
      'THE MOUNTAIN WAKES — the pass has changed!',
      'Rockfall seals the old door. A shortcut tears open.',
      'The torches gutter out. Something old wakes.',
      'Get back to the Trailhead, region 1.',
    ];
    state.clueFound = true;
    state.clueRead = true;
    revealMap();
    return;
  }
  if (shot === 'end') {
    // The run's end, with its outcome.
    state.questDone = true;
    state.turns = 87;
    state.visited = new Set([1, 2, 3, 4, 5, 6, 7]);
    state.mode = 'won';
    state.log = [
      questDoneLine(),
      'THE MOUNTAIN WAKES — the pass has changed!',
      'You slip through the new shortcut, horrors at your heels.',
      'The Trailhead at last. You made it home.',
    ];
    state.clueFound = true;
    state.clueRead = true;
    revealMap();
    return;
  }
}

function boot() {
  const canvas = document.getElementById('game');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  ctx = canvas.getContext('2d');
  const params = new URLSearchParams(window.location.search);
  const seed = params.get('seed') || '8854';
  const shot = params.get('shot');
  state = newGame(seed);
  if (shot) setupShot(state, shot);
  const api = apiFor();
  document.addEventListener('keydown', (event) => {
    const key = event.key;
    if (key.startsWith('Arrow')) event.preventDefault();
    if (key === ' ') event.preventDefault();
    handleKey(state, key, api);
  });
  render();
}

boot();
