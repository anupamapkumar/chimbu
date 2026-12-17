// Run with:  npm test      (plain Node, no dependencies)
const assert = require('assert');
globalThis.PC = {};
require('../src/renderer/util.js');
const Personality = require('../src/renderer/personality.js');
const Brain = require('../src/renderer/brain.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ok  ' + name); };

t('petting raises happiness and affection', () => {
  const p = new Personality(); const h = p.happiness, a = p.affection; p.onPetStart(); p.onPet(3);
  assert(p.happiness > h + 5 && p.affection > a + 5);
});
t('playing consumes energy', () => { const p = new Personality(); const e = p.energy; p.onPlay(5); assert(p.energy < e - 5); });
t('feeding restores energy', () => { const p = new Personality({ energy: 20 }); p.onFeed(); assert(p.energy >= 40); });
t('hunger rises while awake and falls when fed', () => {
  const p = new Personality({ hunger: 20 }); p.tick(120, { sleeping: false }); assert(p.hunger > 20);
  p.onFeed(); assert(p.hunger < 20);
});
t('values stay within 0..100', () => {
  const p = new Personality(); for (let i = 0; i < 500; i++) { p.onPet(10); p.onPlay(10); } p.tick(100000);
  for (const k of ['happiness', 'energy', 'sleepiness', 'affection', 'hunger']) assert(p[k] >= 0 && p[k] <= 100, k);
});
t('sleeping restores energy and lowers sleepiness', () => {
  const p = new Personality({ energy: 10, sleepiness: 90 }); p.tick(60, { sleeping: true });
  assert(p.energy > 40 && p.sleepiness < 40);
});
t('awake time drains energy and builds sleepiness', () => {
  const p = new Personality({ energy: 90, sleepiness: 10 }); p.tick(600, { moving: true }); assert(p.energy < 90 && p.sleepiness > 10);
});
t('serialize/restore round-trips (persistence)', () => {
  const p = new Personality(); p.name = 'Biscuit'; p.happiness = 91; p.affection = 77; p.pets = 5;
  const q = new Personality(JSON.parse(JSON.stringify(p.serialize())));
  assert.strictEqual(q.name, 'Biscuit'); assert(Math.abs(q.happiness - 91) < 2); assert(Math.abs(q.affection - 77) < 2); assert.strictEqual(q.pets, 5);
});
t('garbage in save file is ignored safely', () => {
  const q = new Personality({ name: 42, happiness: 'x', energy: NaN, affection: 500 }); assert.strictEqual(q.name, 'Desktop Cat'); assert(q.affection <= 100);
});

const base = { randomWalk: true, cursorActive: true, hasBall: false };
const P = (o) => Object.assign(new Personality(), { happiness: 50, energy: 70, sleepiness: 20, affection: 50 }, o);
t('low energy -> sleeps far more', () => {
  const tired = Brain.weights(P({ energy: 8, sleepiness: 90 }), base), fresh = Brain.weights(P({ energy: 90, sleepiness: 10 }), base);
  assert(tired.sleep > fresh.sleep * 20); assert.strictEqual(tired.run, 0); assert.strictEqual(tired.jump, 0);
});
t('high happiness -> more playful', () => {
  const h = Brain.weights(P({ happiness: 95 }), base), s = Brain.weights(P({ happiness: 15 }), base);
  assert(h.paws > s.paws * 2 && h.tail > s.tail * 2 && h.roll > s.roll);
});
t('high affection -> follows cursor more often', () => {
  const near = { ...base, cursorNear: true, cursorMoving: true };
  const a = Brain.weights(P({ affection: 95 }), near), b = Brain.weights(P({ affection: 10 }), near);
  assert(a.follow > b.follow * 5);
});
t('high sleepiness -> yawning and lying down', () => {
  const a = Brain.weights(P({ sleepiness: 85 }), base), b = Brain.weights(P({ sleepiness: 5 }), base); assert(a.yawn > b.yawn * 10 && a.lie > b.lie * 2);
});
t('random walking off disables roaming', () => {
  const w = Brain.weights(P({}), { ...base, randomWalk: false }); assert.strictEqual(w.walk, 0); assert.strictEqual(w.run, 0); assert.strictEqual(w.follow, 0);
});
t('ball only chosen when a ball exists', () => {
  assert.strictEqual(Brain.weights(P({}), base).ball, 0); assert(Brain.weights(P({}), { ...base, hasBall: true }).ball > 0);
});
t('no immediate repeats / good variety over 400 decisions', () => {
  const b = new Brain(); const p = P({}); let rep = 0, prev = null; const seen = {};
  for (let i = 0; i < 400; i++) { const id = b.choose(p, base); if (id === prev) rep++; prev = id; seen[id] = (seen[id] || 0) + 1; }
  assert(rep < 400 * 0.06, 'repeats ' + rep); assert(Object.keys(seen).length >= 12, 'variety ' + Object.keys(seen).length);
});
t('never chooses sleep straight after waking', () => {
  const b = new Brain(); const p = P({ energy: 5, sleepiness: 95 }); for (let i = 0; i < 100; i++) assert.notStrictEqual(b.choose(p, { ...base, lastState: 'SLEEP' }), 'sleep');
});
const Notify = require('../src/renderer/notify.js');
t('notifications respect off switch and cooldown', () => {
  const n = new Notify();
  const p = P({ hunger: 90, energy: 80, sleepiness: 10 });
  assert.strictEqual(n.pick(p, { prefs: { notifications: false } }), null);
  const a = n.pick(p, { prefs: { notifications: true, notifyFreq: 'often' } });
  assert(a && a.kind === 'hungry');
  assert.strictEqual(n.pick(p, { prefs: { notifications: true, notifyFreq: 'often' } }), null);
});
console.log(`\n${n} logic tests passed`);
