// world.js — builds the seeded mountain pass: nine connected regions,
// their walls and doors, terrain, hazards, gear, clues and inhabitants.
// One job: turn a seed into a world. It never draws and never reads input.

export const MAP_W = 60;
export const MAP_H = 25;

export const REGION_NAMES = {
  1: 'Trailhead',
  2: 'Pine Shelf',
  3: 'Wind Gap',
  4: 'Old Quarry',
  5: 'Dark Hollow',
  6: 'Chasm Cut',
  7: 'Shrine Terrace',
  8: 'Rubble Field',
  9: 'The Summit',
};

export function regionOf(x, y) {
  const rx = x < 20 ? 0 : x < 40 ? 1 : 2;
  const ry = y < 8 ? 0 : y < 16 ? 1 : 2;
  return ry * 3 + rx + 1;
}

export function regionRect(id) {
  const col = (id - 1) % 3;
  const row = Math.floor((id - 1) / 3);
  const x0 = col === 0 ? 1 : col === 1 ? 21 : 41;
  const x1 = col === 0 ? 19 : col === 1 ? 39 : 58;
  const y0 = row === 0 ? 1 : row === 1 ? 9 : 17;
  const y1 = row === 0 ? 7 : row === 1 ? 15 : 23;
  return { x0, x1, y0, y1 };
}

// A wall tile blocks movement and sight; a chasm tile blocks movement
// unless the walker carries a rope; rubble costs an extra turn unless
// the walker wears sturdy boots.
export function isWallTile(ch) {
  return ch === '#' || ch === '^' || ch === 'Y' || ch === 'X';
}

export function createWorld(rng, seed) {
  const grid = [];
  for (let y = 0; y < MAP_H; y++) {
    const row = [];
    for (let x = 0; x < MAP_W; x++) {
      row.push(x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1 ? '#' : '.');
    }
    grid.push(row);
  }

  // Interior walls split the map into a 3x3 grid of regions.
  for (let y = 1; y < MAP_H - 1; y++) {
    if (y === 8 || y === 16) continue;
    grid[y][20] = '#';
    grid[y][40] = '#';
  }
  for (let x = 1; x < MAP_W - 1; x++) {
    if (x === 20 || x === 40) continue;
    grid[8][x] = '#';
    grid[16][x] = '#';
  }
  grid[8][20] = '#';
  grid[8][40] = '#';
  grid[16][20] = '#';
  grid[16][40] = '#';

  // One door in every wall segment between two regions.
  const doors = [];
  const cutDoor = (x, y, vertical) => {
    grid[y][x] = '.';
    doors.push({ x, y, vertical });
  };
  // Vertical walls: three segments each.
  for (const wx of [20, 40]) {
    for (const [y0, y1] of [[1, 7], [9, 15], [17, 23]]) {
      cutDoor(wx, rng.int(y0, y1), true);
    }
  }
  // Horizontal walls: three segments each.
  for (const wy of [8, 16]) {
    for (const [x0, x1] of [[1, 19], [21, 39], [41, 58]]) {
      cutDoor(rng.int(x0, x1), wy, false);
    }
  }

  // Hazards: one dark region, one chasm region, one cursed region and one
  // rubble region, all among regions 2..9 (region 1, the Trailhead, is safe).
  const hazardRegions = rng.shuffle([2, 3, 4, 5, 6, 7, 8, 9]);
  const hazards = {
    dark: hazardRegions[0],
    chasm: hazardRegions[1],
    cursed: hazardRegions[2],
    rubble: hazardRegions[3],
  };

  const at = (x, y) => grid[y][x];
  const set = (x, y, ch) => {
    grid[y][x] = ch;
  };

  // Scatter rocks, pines and rubble inside every region.
  for (let id = 1; id <= 9; id++) {
    const r = regionRect(id);
    const scatter = (count, ch) => {
      for (let n = 0; n < count; n++) {
        const x = rng.int(r.x0, r.x1);
        const y = rng.int(r.y0, r.y1);
        if (at(x, y) === '.') set(x, y, ch);
      }
    };
    scatter(5, '^');
    scatter(4, 'Y');
    scatter(id === hazards.rubble ? 26 : 7, ',');
  }

  // The chasm region: a vertical band of chasm tiles across its middle.
  {
    const r = regionRect(hazards.chasm);
    const cx = r.x0 + Math.floor((r.x1 - r.x0) / 2);
    for (let y = r.y0; y <= r.y1; y++) {
      if (at(cx, y) === '.' || at(cx, y) === ',') set(cx, y, '~');
      if (at(cx + 1, y) === '.' || at(cx + 1, y) === ',') set(cx + 1, y, '~');
    }
  }

  // The trailhead: where the adventurer starts, and where a finished run ends.
  const trailhead = { x: 3, y: 3 };
  set(trailhead.x, trailhead.y, 'T');

  // The quest: exactly one per seed.
  const questTypes = ['relic', 'curse', 'beast'];
  const questType = questTypes[rng.int(0, 2)];
  const targetRegion = rng.int(2, 9);
  const clueRegion = rng.int(2, 9);
  const falseRegions = rng.shuffle([2, 3, 4, 5, 6, 7, 8, 9].filter((n) => n !== clueRegion));

  // A random open floor tile inside a region.
  const openTile = (regionId, tries = 60) => {
    const r = regionRect(regionId);
    for (let n = 0; n < tries; n++) {
      const x = rng.int(r.x0, r.x1);
      const y = rng.int(r.y0, r.y1);
      if (at(x, y) === '.') return { x, y };
    }
    return { x: r.x0, y: r.y0 };
  };

  // Quest target.
  let questPos = null;
  if (questType === 'relic') {
    questPos = openTile(targetRegion);
    set(questPos.x, questPos.y, '*');
  } else if (questType === 'curse') {
    questPos = openTile(targetRegion);
    set(questPos.x, questPos.y, 'S');
  } else {
    questPos = openTile(targetRegion);
  }

  // The true clue: an inscription naming the true region. Two false leads:
  // a hermit who swears otherwise, and a torn map pointing elsewhere.
  const cluePos = openTile(clueRegion);
  set(cluePos.x, cluePos.y, 'i');
  const hermitRegion = falseRegions[0];
  const mapRegion = falseRegions[1];
  const hermitPos = openTile(hermitRegion);
  const mapPos = openTile(mapRegion);
  set(mapPos.x, mapPos.y, 'm');

  // Gear: each piece waits in a region other than the one that needs it.
  const gearRegion = (hazardRegion) => {
    const pool = [2, 3, 4, 5, 6, 7, 8, 9].filter((n) => n !== hazardRegion);
    return rng.pick(pool);
  };
  const gearSpots = {};
  const gearKinds = [
    ['torch', hazards.dark],
    ['rope', hazards.chasm],
    ['ward', hazards.cursed],
    ['boots', hazards.rubble],
  ];
  for (const [kind, hazardRegion] of gearKinds) {
    const region = gearRegion(hazardRegion);
    const pos = openTile(region);
    gearSpots[kind] = { ...pos, region };
  }

  // Consumables scattered through the pass.
  const items = [];
  const glyph = { torch: '!', rope: '&', ward: 'o', boots: '=', potion: '+', scroll: '?' };
  for (const [kind, spot] of Object.entries(gearSpots)) {
    items.push({ x: spot.x, y: spot.y, kind, glyph: glyph[kind] });
  }
  for (const kind of ['potion', 'potion', 'scroll']) {
    const region = rng.int(2, 9);
    const pos = openTile(region);
    items.push({ x: pos.x, y: pos.y, kind, glyph: glyph[kind] });
  }

  // Inhabitants: swarming bats, pack wolves, and one stone guardian
  // holding a chokepoint door.
  const enemies = [];
  const spawnIn = (regionId, kind, count) => {
    for (let n = 0; n < count; n++) {
      const pos = openTile(regionId);
      enemies.push({ x: pos.x, y: pos.y, kind, hp: kind === 'bat' ? 1 : kind === 'wolf' ? 3 : 8 });
    }
  };
  const batRegions = rng.shuffle([2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 3);
  for (const r of batRegions) spawnIn(r, 'bat', rng.int(2, 3));
  const wolfRegions = rng.shuffle([2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 2);
  for (const r of wolfRegions) spawnIn(r, 'wolf', rng.int(2, 3));
  const door = rng.pick(doors);
  enemies.push({ x: door.x, y: door.y, kind: 'guardian', hp: 8, guardDoor: true });
  if (questType === 'beast') {
    enemies.push({ x: questPos.x, y: questPos.y, kind: 'beast', hp: 12 });
  }

  return {
    seed,
    grid,
    doors,
    hazards,
    trailhead,
    questType,
    targetRegion,
    questPos,
    cluePos,
    clueRegion,
    hermitPos,
    hermitRegion,
    mapPos,
    mapRegion,
    gearSpots,
    items,
    enemies,
  };
}

// Is the tile walkable for someone carrying (or not carrying) a rope?
export function walkable(world, x, y, hasRope) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return false;
  const ch = world.grid[y][x];
  if (isWallTile(ch)) return false;
  if (ch === '~' && !hasRope) return false;
  return true;
}
