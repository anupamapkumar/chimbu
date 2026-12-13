/* Autonomous behaviour: random timers + weights that depend on happiness/energy/sleepiness/affection.
   Recent choices are penalised so the cat never loops on one action. */
(function (g) {
  const PC = (g.PC = g.PC || {});
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  class Brain {
    constructor() { this.history = []; }

    /** weights for every behaviour given the stats. Pure function -> unit-testable. */
    static weights(p, o) {
      const h = p.happiness / 100, e = p.energy / 100, s = p.sleepiness / 100, a = p.affection / 100;
      const rw = o.randomWalk ? 1 : 0;
      const exhausted = p.energy < 18 || p.sleepiness > 88;
      const near = !!o.cursorNear;
      const moving = !!o.cursorMoving;
      const idleLong = !!o.idleLong;
      const bottom = !!o.cursorBottom; // mouse moving along the bottom desk strip
      const W = {
        walk: 16 * (0.35 + e) * rw * (idleLong ? 0.35 : 1) * (bottom && moving ? 0.4 : 1),
        run: 3.5 * e * e * (0.4 + h) * rw * (idleLong ? 0.2 : 1),
        jump: 2.5 * e * (0.4 + h) * rw * (idleLong ? 0.15 : 1),
        // Stronger follow when the pointer is nearby / along the bottom and moving
        follow: (24 * a * a * (o.cursorActive ? 1 : 0.15) + (near && moving ? 38 : near ? 16 : 0) + (bottom && moving ? 55 : bottom ? 20 : 0)) * rw,
        sit: 22 + 12 * s + (idleLong ? 18 : 0),
        lie: 6 + 22 * s + (idleLong ? 14 : 0),
        idle: 8,
        look: 4, tilt: 3, meow: 2 + 4 * a, tailflick: 3, watch: 10 + 14 * a + (near ? 20 : 0),
        groom: 6 + 3 * (1 - h),
        stretch: 3 + 8 * s,
        yawn: 14 * s * s + (idleLong ? 22 : 0),
        sleep: exhausted ? 70 : (s > 0.45 || e < 0.3 || idleLong) ? 3 + 28 * s * s + 14 * (1 - e) + (idleLong ? 24 : 0) : 0.2,
        paws: 7 * h * (0.3 + e) * (near && moving ? 1.8 : 0.7),
        tail: 4 * h * e,
        roll: 3 * h * (0.4 + a),
        bat: near && moving ? 18 * e * (0.4 + h) : 0,
        hop: 5 * h * e,
        pounce: 4.5 * e * (0.35 + h) * rw,
        zoomies: 3.5 * e * e * (0.4 + h) * rw,
        stalk: 4 * e * (0.3 + a) * rw,
        wiggle: 4 * h * (0.35 + a),
        scratchPlay: 3.5 * h * (0.4 + e),
        ball: o.hasBall ? 40 * e : 0,
      };
      if (exhausted) {
        for (const k of ['run', 'jump', 'paws', 'tail', 'roll', 'follow', 'ball', 'bat', 'hop', 'pounce', 'zoomies', 'stalk', 'wiggle', 'scratchPlay']) W[k] = 0;
        W.walk *= 0.2;
      }
      return W;
    }
    choose(p, o) {
      const W = Brain.weights(p, o); const items = [];
      const last = this.history[this.history.length - 1];
      for (const id in W) {
        let w = W[id];
        if (id === last) w *= 0.03; else if (this.history.slice(-4).includes(id)) w *= 0.3;
        if (o.lastState === 'SLEEP' && id === 'sleep') w = 0;
        items.push({ id, w });
      }
      const r = PC.weighted(items).id; this.history.push(r); if (this.history.length > 8) this.history.shift(); return r;
    }

    /** start whatever `id` means for this cat */
    start(cat, id) {
      const W = PC.world, k = cat.k, env = cat.env;
      const farX = (min, max) => W.clampX(cat.x + (Math.random() < 0.5 ? -1 : 1) * rand(min, max) * k, 90 * k);
      switch (id) {
        case 'walk': { const tx = farX(180, 800); return cat.go('WALK', { tx, ty: W.randomY(tx), speedMul: rand(0.75, 1.15) }); }
        case 'run': { const tx = farX(500, 1500); return cat.go('RUN', { tx, ty: W.randomY(tx), speedMul: rand(0.8, 1.15) }); }
        case 'jump': return cat.go('JUMP', { h: rand(60, 130), dx: rand(-170, 170), next: null });
        case 'follow': return cat.go('WALK', { follow: true, off: pick([-1, 1]) * rand(70, 130) * k, stop: 70, maxT: 14, speedMul: 1.15 });
        case 'sit': return cat.go('SIT', { act: 'sit' });
        case 'lie': return cat.go('SIT', { act: 'lie', dur: rand(7, 16) });
        case 'idle': return cat.go('IDLE', { act: 'stand' });
        case 'look': case 'tilt': case 'meow': case 'tailflick': case 'watch': return cat.go('IDLE', { act: id });
        case 'groom': return cat.go('GROOM', {});
        case 'stretch': return cat.go('STRETCH', {});
        case 'yawn': return cat.go('STRETCH', { act: 'yawn', dur: 1.9 });
        case 'sleep': return cat.go('SLEEP', {});
        case 'paws': return cat.go('PLAY', { act: 'paws' });
        case 'tail': return cat.go('PLAY', { act: 'tail' });
        case 'roll': return cat.go('PLAY', { act: 'roll' });
        case 'bat': return cat.go('PLAY', { act: 'bat', dur: rand(2.5, 4.5) });
        case 'hop': return cat.go('PLAY', { act: 'hop' });
        case 'pounce': return cat.go('PLAY', { act: 'pounce' });
        case 'zoomies': return cat.go('PLAY', { act: 'zoomies' });
        case 'stalk': return cat.go('PLAY', { act: 'stalk' });
        case 'wiggle': return cat.go('PLAY', { act: 'wiggle' });
        case 'scratchPlay': return cat.go('PLAY', { act: 'scratchPlay' });
        case 'ball': return cat.go('PLAY', { act: 'ball' });
      }
      return cat.go('SIT', {});
    }

    /** called whenever the cat finishes its current behaviour */
    decide(cat) {
      const env = cat.env, W = PC.world, s = cat.state;
      if (s === 'SLEEP') { cat.go('WAKE'); return 'wake'; }
      if (s === 'WAKE') { if (Math.random() < 0.65) { cat.go('STRETCH', {}); return 'stretch'; } cat.go('SIT', { act: 'sit', dur: rand(3, 6) }); return 'sit'; }
      if (s === 'JUMP' && cat.data.next) { cat.go(cat.data.next.state, cat.data.next.arg); return 'chain'; }
      if (s === 'STARTLED' && cat.act === 'startled' && Math.random() < 0.5) { const tx = W.clampX(cat.x - cat.dir * rand(300, 700) * cat.k, 90 * cat.k); cat.go('RUN', { tx, ty: W.randomY(tx), speedMul: 1 }); return 'flee'; }
      if (s === 'LAND' && cat.data.fromDrop) { const r = Math.random(); if (r < 0.5) cat.go('STARTLED', { act: 'annoyed' }); else if (r < 0.8) cat.go('SIT', { act: 'sit', dur: rand(2, 4) }); else cat.go('PETTED', { act: 'happy' }); return 'dropped'; }
      const c = env.cursor || {};
      const near = c.active && Math.hypot((c.x || 0) - cat.x, (c.y || 0) - cat.y) < 220 * cat.k;
      const bottom = c.active && PC.world.cursorInBottom(c.x || 0, c.y || 0);
      const id = this.choose(env.pers, {
        randomWalk: env.prefs.randomWalk,
        cursorActive: !!c.active,
        cursorNear: near,
        cursorMoving: !!c.active && (c.speed || 0) > 40,
        cursorBottom: bottom,
        idleLong: !!env.idleLong,
        hasBall: !!env.toys.ball,
        lastState: s,
      });
      this.start(cat, id); return id;
    }
  }
  PC.Brain = Brain;
  if (typeof module !== 'undefined') module.exports = Brain;
})(typeof window !== 'undefined' ? window : globalThis);
