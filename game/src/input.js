// input.js — keyboard turns: one key, one turn. One job: translate keys
// into game actions. It never draws and never owns the state.

const MOVE_KEYS = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
  k: [0, -1],
  j: [0, 1],
  h: [-1, 0],
  l: [1, 0],
};

// api: { start, move(dx,dy), wait, act, beginThrow, throwAt(dx,dy),
//        cancelThrow, potion, toggleInventory, toggleHelp, restart,
//        closeOverlays }
export function handleKey(state, key, api) {
  if (state.mode === 'title') {
    api.start();
    return;
  }
  if (state.mode === 'dead' || state.mode === 'won') {
    if (key === 'r' || key === 'R') api.restart();
    return;
  }
  if (key === 'Escape') {
    if (state.throwMode) api.cancelThrow();
    else api.closeOverlays();
    return;
  }
  if (state.showHelp) {
    if (key === '?' || key === 'i') api.toggleHelp();
    return;
  }
  if (state.showInventory) {
    if (key === 'i' || key === '?') api.toggleInventory();
    return;
  }
  if (state.throwMode) {
    const dir = MOVE_KEYS[key];
    if (dir) api.throwAt(dir[0], dir[1]);
    else if (key === 't') api.cancelThrow();
    return;
  }
  if (key === '?') {
    api.toggleHelp();
    return;
  }
  if (key === 'i' || key === 'I') {
    api.toggleInventory();
    return;
  }
  if (key === 'r' || key === 'R') {
    api.restart();
    return;
  }
  if (key === '.') {
    api.wait();
    return;
  }
  if (key === 'g' || key === 'G') {
    api.act();
    return;
  }
  if (key === 't' || key === 'T') {
    api.beginThrow();
    return;
  }
  if (key === 'u' || key === 'U') {
    api.potion();
    return;
  }
  const dir = MOVE_KEYS[key];
  if (dir) api.move(dir[0], dir[1]);
}
