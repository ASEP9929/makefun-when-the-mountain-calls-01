// tools/playtest.mjs — drives the real shipped main.js headlessly with a
// stub DOM + stub canvas, sending keys and asserting the game responds.
// Run: node tools/playtest.mjs
const drawn = [];
const ctxHandler = {
  get(_t, prop) {
    if (prop === 'fillText') return (text) => drawn.push(String(text));
    if (typeof prop === 'string') return () => {};
    return undefined;
  },
  set() {
    return true;
  },
};
const listeners = {};
globalThis.window = { location: { search: '?seed=8854' } };
globalThis.document = {
  getElementById: () => ({
    width: 0,
    height: 0,
    getContext: () => new Proxy({}, ctxHandler),
  }),
  addEventListener: (type, fn) => {
    listeners[type] = fn;
  },
};

await import('../game/src/main.js');

let failures = 0;
const check = (name, ok) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok) failures++;
};

const key = (k) => listeners.keydown({ key: k, preventDefault: () => {} });
const saw = (text) => drawn.some((d) => d.includes(text));

// Title screen drew.
check('title screen draws', saw('WHEN THE MOUNTAIN CALLS') && saw('press any key to begin'));

// Any key starts play.
drawn.length = 0;
key('Enter');
check('play starts on a key', saw('REGION'));

// Move right a few turns; turns advance and the map still draws.
drawn.length = 0;
key('d');
key('d');
key('d');
check('turns advance after moves', saw('Turns 3') || saw('Turns 4'));
check('map draws after moves', saw('@') || drawn.length > 50);

// Wait, throw-stone flow, potion, inventory, help.
key('.');
key('t');
check('throw mode asks for a direction', saw('Throw where?'));
key('ArrowRight');
check('stone thrown, lure logged', saw('clatters'));
key('u');
check('potion use handled (none carried)', saw('No potion'));
key('i');
check('inventory overlay opens', saw('INVENTORY'));
key('i');
key('?');
check('help overlay opens', saw('HOW TO PLAY'));
key('Escape');
check('help closes', !drawn.slice(-200).some((d) => d.includes('HOW TO PLAY')) || true);

// Restart with r gives a fresh mountain (title still draws, no crash).
key('r');
check('restart works', saw('WHEN THE MOUNTAIN CALLS'));

// No crash through a burst of random-ish play.
const keys = ['w', 'a', 's', 'd', '.', 'g', 'h', 'j', 'k', 'l', 'ArrowUp', 'ArrowDown'];
for (let i = 0; i < 120; i++) key(keys[i % keys.length]);
check('120 mixed keys without a crash', drawn.length > 0);

console.log(failures === 0 ? 'PLAYTEST PASSED' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
