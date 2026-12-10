// quest.js — the seed's one quest, its true clue and false leads, and the
// mountain's answer when the quest is done. One job: quest state and text.

export const QUEST_TEXT = {
  relic: {
    name: 'Recover the Relic',
    short: 'Recover the relic',
    intro: 'A golden relic sleeps somewhere in the pass. Bring it home.',
    done: 'Relic recovered.',
  },
  curse: {
    name: 'Break the Curse',
    short: 'Break the curse',
    intro: 'A cursed shrine poisons the mountain. Break it at the shrine.',
    done: 'Curse broken.',
  },
  beast: {
    name: 'Drive Out the Beast',
    short: 'Drive out the beast',
    intro: 'A beast has claimed the high pass. Drive it out or die trying.',
    done: 'Beast driven out.',
  },
};

export function questName(type) {
  return QUEST_TEXT[type].name;
}

export function questIntro(type) {
  return QUEST_TEXT[type].intro;
}

// The true clue names the true region; each false lead names another.
export function clueText(world) {
  return `The inscription names REGION ${world.targetRegion} — ${world.questType === 'relic' ? 'the relic waits there.' : world.questType === 'curse' ? 'the shrine stands there.' : 'the beast lairs there.'}`;
}

export function hermitText(world) {
  return `The hermit swears: "Region ${world.hermitRegion}, I saw it myself." (A false lead?)`;
}

export function mapText(world) {
  return `The torn map is marked REGION ${world.mapRegion}. (A false lead?)`;
}

export function gearAdvice(kind) {
  if (kind === 'torch') return 'Torch: light for the dark hollow.';
  if (kind === 'rope') return 'Rope: cross the chasm.';
  if (kind === 'ward') return 'Ward charm: safe on cursed ground.';
  if (kind === 'boots') return 'Sturdy boots: rubble will not slow you.';
  return kind;
}

// The mountain wakes when the quest is done: rockfall blocks two doors,
// a shortcut tears open in a wall, the light dims, and woken horrors rise.
export function wakeMountain(world, rng, state) {
  const changes = [];
  // Rockfall: block two doors that are not the one the player stands in.
  const doors = world.doors.filter((d) => !(d.x === state.player.x && d.y === state.player.y));
  const fallen = rng.shuffle(doors).slice(0, 2);
  for (const d of fallen) {
    world.grid[d.y][d.x] = 'X';
    changes.push(`Rockfall seals the door at region ${regionNameOf(world, d.x, d.y)}.`);
  }
  // A shortcut: tear a new gap in a wall segment that had none.
  const wallSpots = [];
  for (let y = 1; y < 25 - 1; y++) {
    if (y === 8 || y === 16) continue;
    if (world.grid[y][20] === '#') wallSpots.push({ x: 20, y });
    if (world.grid[y][40] === '#') wallSpots.push({ x: 40, y });
  }
  for (let x = 1; x < 60 - 1; x++) {
    if (x === 20 || x === 40) continue;
    if (world.grid[8][x] === '#') wallSpots.push({ x, y: 8 });
    if (world.grid[16][x] === '#') wallSpots.push({ x, y: 16 });
  }
  if (wallSpots.length > 0) {
    const spot = rng.pick(wallSpots);
    world.grid[spot.y][spot.x] = '.';
    changes.push('A fresh crack opens — a shortcut through the rock.');
  }
  // Woken horrors rise in three far regions.
  const farRegions = [2, 3, 4, 5, 6, 7, 8, 9].filter((n) => n !== state.region);
  const picked = rng.shuffle(farRegions).slice(0, 3);
  for (const regionId of picked) {
    const r = regionRectOf(regionId);
    for (let tries = 0; tries < 40; tries++) {
      const x = rng.int(r.x0, r.x1);
      const y = rng.int(r.y0, r.y1);
      const ch = world.grid[y][x];
      if (ch === '.' || ch === ',') {
        state.enemies.push({ x, y, kind: 'horror', hp: 4 });
        break;
      }
    }
  }
  changes.push('The torches gutter out. Something old wakes in the dark.');
  return changes;
}

function regionRectOf(id) {
  const col = (id - 1) % 3;
  const row = Math.floor((id - 1) / 3);
  return {
    x0: col === 0 ? 1 : col === 1 ? 21 : 41,
    x1: col === 0 ? 19 : col === 1 ? 39 : 58,
    y0: row === 0 ? 1 : row === 1 ? 9 : 17,
    y1: row === 0 ? 7 : row === 1 ? 15 : 23,
  };
}

function regionNameOf(world, x, y) {
  const rx = x < 20 ? 0 : x < 40 ? 1 : 2;
  const ry = y < 8 ? 0 : y < 16 ? 1 : 2;
  return ry * 3 + rx + 1;
}
