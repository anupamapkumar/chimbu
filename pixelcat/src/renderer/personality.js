/* Happiness / Energy / Sleepiness / Affection / Hunger  (0..100). Behaviour reads these, actions change them. */
(function (g) {
  const PC = (g.PC = g.PC || {});
  const clamp = (v) => Math.max(0, Math.min(100, v));
  const KEYS = ['happiness', 'energy', 'sleepiness', 'affection', 'hunger'];
  const DEFAULT_NAME = 'Desktop Cat';

  class Personality {
    constructor(saved) {
      this.name = DEFAULT_NAME;
      this.happiness = 60; this.energy = 80; this.sleepiness = 20; this.affection = 40; this.hunger = 28;
      this.pets = 0; this.meals = 0; this.lastSeen = Date.now();
      if (saved) {
        if (typeof saved.name === 'string' && saved.name.trim()) this.name = saved.name.slice(0, 16);
        for (const k of KEYS) if (Number.isFinite(saved[k])) this[k] = clamp(saved[k]);
        this.pets = saved.pets | 0; this.meals = saved.meals | 0;
        const mins = Math.min(480, Math.max(0, (Date.now() - (saved.lastSeen || Date.now())) / 60000));
        this.tick(mins * 60, { sleeping: false, offline: true });
      }
    }
    tick(sec, { sleeping = false, moving = false, playing = false, offline = false } = {}) {
      const k = offline ? 0.35 : 1;
      if (sleeping) {
        this.energy = clamp(this.energy + 0.9 * sec * k);
        this.sleepiness = clamp(this.sleepiness - 1.1 * sec * k);
        this.hunger = clamp(this.hunger + 0.015 * sec * k);
      } else {
        this.energy = clamp(this.energy - ((playing ? 0.22 : moving ? 0.14 : 0.05) * sec * k));
        this.sleepiness = clamp(this.sleepiness + (0.06 + (100 - this.energy) * 0.0012) * sec * k);
        this.hunger = clamp(this.hunger + (0.045 + (moving ? 0.02 : 0)) * sec * k);
      }
      this.happiness = clamp(this.happiness + (45 - this.happiness) * 0.0016 * sec * k);
      this.affection = clamp(this.affection - 0.012 * sec * k);
    }
    add(delta) { for (const k in delta) this[k] = clamp(this[k] + delta[k]); }
    onPet(sec) { this.add({ happiness: 2.2 * sec, affection: 2.8 * sec, energy: -0.1 * sec }); }
    onPetStart() { this.pets++; this.add({ happiness: 3, affection: 4 }); }
    onFeed() { this.meals++; this.add({ happiness: 12, energy: 22, sleepiness: 8, affection: 4, hunger: -58 }); }
    onPlay(sec) { this.add({ happiness: 1.6 * sec, energy: -2.4 * sec, sleepiness: 0.4 * sec, hunger: 0.08 * sec }); }
    onStartled() { this.add({ happiness: -3, energy: -1 }); }
    onDropped() { this.add({ happiness: -2 }); }
    onWake() { this.add({ happiness: -1 }); }
    get mood() {
      if (this.hunger > 85) return 'hungry';
      if (this.sleepiness > 80 || this.energy < 12) return 'sleepy';
      if (this.happiness > 75) return 'happy';
      if (this.happiness < 25) return 'grumpy';
      return 'calm';
    }
    serialize() {
      return { name: this.name, happiness: this.happiness, energy: this.energy, sleepiness: this.sleepiness,
        affection: this.affection, hunger: this.hunger, pets: this.pets, meals: this.meals, lastSeen: Date.now() };
    }
  }
  Personality.DEFAULT_NAME = DEFAULT_NAME;
  PC.Personality = Personality;
  if (typeof module !== 'undefined') module.exports = Personality;
})(typeof window !== 'undefined' ? window : globalThis);
