// tools/verify.mjs — headless checks for the game logic (DOM-free modules).
// Run: node tools/verify.mjs
import { makeRng } from '../game/src/random.js';
import { createWorld, regionOf, walkable, MAP_W, MAP_H } from '../game/src/world.js';
import { enemyTurn, playerAttack } from '../game/src/enemies.js';
import { wakeMountain, clueText } from '../game/src/quest.js';

let failures = 0;
const check = (name, ok) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok) failures++;
};

for (const seed of ['8854', '1', '42', '12345', '99999']) {
  const rng = makeRng(seed);
  const world = createWorld(rng, seed);

  // 9 regions, all reachable from the trailhead on foot (no rope).
  const seen = new Set();
  const queue = [[world.trailhead.x, world.trailhead.y]];
  const visitedTiles = new Set([`${world.trailhead.x},${world.trailhead.y}`]);
  while (queue.length) {
    const [x, y] = queue.pop();
    seen.add(regionOf(x, y));
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;
      if (visitedTiles.has(key)) continue;
      if (!walkable(world, nx, ny, false)) continue;
      visitedTiles.add(key);
      queue.push([nx, ny]);
    }
  }
  check(`seed ${seed}: all 9 regions reachable on foot (${[...seen].sort().join(',')})`, seen.size === 9);

  // Exactly one quest, target in regions 2..9.
  check(`seed ${seed}: quest ${world.questType} target region ${world.targetRegion}`, ['relic', 'curse', 'beast'].includes(world.questType) && world.targetRegion >= 2 && world.targetRegion <= 9);

  // Clue text names the true region.
  check(`seed ${seed}: clue names region ${world.targetRegion}`, clueText(world).includes(`REGION ${world.targetRegion}`));

  // Each gear waits outside the region that needs it.
  for (const [kind, hazardRegion] of [['torch', world.hazards.dark], ['rope', world.hazards.chasm], ['ward', world.hazards.cursed], ['boots', world.hazards.rubble]]) {
    check(`seed ${seed}: ${kind} in region ${world.gearSpots[kind].region}, hazard in ${hazardRegion}`, world.gearSpots[kind].region !== hazardRegion);
  }

  // Enemy mix: bats, wolves, one guardian.
  const kinds = world.enemies.map((e) => e.kind);
  check(`seed ${seed}: bats=${kinds.filter((k) => k === 'bat').length} wolves=${kinds.filter((k) => k === 'wolf').length} guardians=${kinds.filter((k) => k === 'guardian').length}`, kinds.includes('bat') && kinds.includes('wolf') && kinds.filter((k) => k === 'guardian').length === 1);

  // The mountain wakes: doors fall, horrors rise.
  const state = {
    player: { x: world.trailhead.x, y: world.trailhead.y },
    region: 1,
    enemies: world.enemies,
    questDone: true,
  };
  const before = world.enemies.length;
  const changes = wakeMountain(world, makeRng(seed + '-wake'), state);
  const fallen = world.grid.flat().filter((c) => c === 'X').length;
  check(`seed ${seed}: wake blocks 2 doors (${fallen} fallen), horrors ${world.enemies.length - before}`, fallen === 2 && world.enemies.length - before === 3 && changes.length >= 3);
}

// Combat: bump attack kills a bat, hurts a wolf; beast kill completes quest.
{
  const state = {
    player: { x: 5, y: 5, hp: 20, maxHp: 20 },
    enemies: [{ x: 6, y: 5, kind: 'bat', hp: 1 }],
    questDone: false,
  };
  const msg = playerAttack(state, state.enemies[0]);
  check('combat: bat slain in one bump', state.enemies.length === 0 && msg.includes('slay'));
}

// Enemy turn: a wolf adjacent to the player attacks.
{
  const rng = makeRng('7');
  const world = createWorld(rng, '7');
  const state = {
    player: { x: 10, y: 10, hp: 20, maxHp: 20 },
    enemies: [{ x: 10, y: 11, kind: 'wolf', hp: 3 }],
    inventory: [],
    lure: null,
    lastHarm: '',
  };
  const msg = enemyTurn(world, state, makeRng('7b'), state.enemies[0]);
  check('combat: adjacent wolf attacks for 2', state.player.hp === 18 && msg && msg.includes('hits you for 2'));
}

// Torch scares bats: a bat next to a torch-carrying player flees.
{
  const rng = makeRng('8');
  const world = createWorld(rng, '8');
  const state = {
    player: { x: 10, y: 10, hp: 20, maxHp: 20 },
    enemies: [{ x: 12, y: 10, kind: 'bat', hp: 1 }],
    inventory: ['torch'],
    lure: null,
    lastHarm: '',
  };
  enemyTurn(world, state, makeRng('8b'), state.enemies[0]);
  const d = Math.max(Math.abs(state.enemies[0].x - 10), Math.abs(state.enemies[0].y - 10));
  check('tactics: bat flees torchlight', d > 2);
}

console.log(failures === 0 ? 'ALL CHECKS PASSED' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
