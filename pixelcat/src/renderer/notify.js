/* Native Windows toast selection — kept separate from animation. */
(function (g) {
  const PC = (g.PC = g.PC || {});
  const GAP = { rare: 12 * 60 * 1000, normal: 5 * 60 * 1000, often: 2.5 * 60 * 1000 };
  const KIND_GAP = 9 * 60 * 1000;

  const LINES = {
    miss: ['Hey! I miss you. Come play with me!', 'Where did you go?', 'Look at me!'],
    hungry: ["I'm hungry! Can you feed me?", "I'm hungry!"],
    sleepy: ["I'm getting sleepy...", "I'm sleepy."],
    sleep: ["Good night! I'm going to sleep."],
    wake: ["I'm awake again!", "I'm awake!"],
    play: ['Come play ball with me!', "Let's play!"],
    love: ['I love spending time with you!'],
    bored: ["I'm bored!", 'Hey, what are you doing?', 'Pet me please!'],
  };

  class Notify {
    constructor() { this.lastAny = 0; this.lastKind = {}; this.said = 0; }
    gap(prefs) { return GAP[prefs.notifyFreq] || GAP.normal; }
    pick(p, o) {
      const prefs = o.prefs || {};
      if (prefs.notifications === false) return null;
      const now = Date.now();
      if (now - this.lastAny < this.gap(prefs)) return null;
      let kind = '';
      if (o.justSlept) kind = 'sleep';
      else if (o.justWoke) kind = 'wake';
      else if (o.wantPlay) kind = 'play';
      else if (p.hunger > 78) kind = 'hungry';
      else if (p.sleepiness > 82 || p.energy < 16) kind = 'sleepy';
      else if (o.hasBall && p.energy > 35) kind = 'play';
      else if (o.idleLong && p.affection < 45) kind = 'miss';
      else if (p.happiness > 82 && p.affection > 70 && Math.random() < 0.25) kind = 'love';
      else if (o.idleLong && p.happiness < 40) kind = 'bored';
      else if (o.idleLong) kind = 'miss';
      if (!kind) return null;
      if (now - (this.lastKind[kind] || 0) < KIND_GAP) return null;
      const pool = LINES[kind] || ['Hey!'];
      const body = pool[Math.floor(Math.random() * pool.length)];
      this.lastAny = now; this.lastKind[kind] = now;
      return { kind, title: p.name || 'Desktop Cat', body };
    }
    say(cat, text, force) {
      const now = Date.now();
      if (!force && now - this.said < 14000) return;
      this.said = now;
      cat.bubble('text', 18, 0, { text, life: 2.4, vy: -18 });
    }
    moodLine(p, o) {
      if (p.hunger > 75) return "I'm hungry!";
      if (p.energy < 18 || p.sleepiness > 80) return "I'm sleepy.";
      if (o.idleLong && p.affection < 50) return 'Pet me please!';
      if (o.hasBall) return 'Hey, play with me!';
      if (p.happiness > 80) return 'That was fun!';
      if (o.cursorNear) return "I'm watching you!";
      if (o.idleLong) return 'Where did you go?';
      return null;
    }
  }
  PC.Notify = Notify;
  if (typeof module !== 'undefined') module.exports = Notify;
})(typeof window !== 'undefined' ? window : globalThis);
