/* Central behaviour: one activity at a time, weighted by needs. Recent choices are penalised. */
(function (g) {
  const PC = (g.PC = g.PC || {});
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  class Brain {
    constructor() { this.history = []; this.lastFollowAt = 0; this.lastBallAt = 0; }

    static weights(p, o) {
      const h = p.happiness / 100, e = p.energy / 100, s = p.sleepiness / 100, a = p.affection / 100;
      const hun = (p.hunger || 0) / 100;
      const rw = o.randomWalk ? 1 : 0;
      const exhausted = p.energy < 18 || p.sleepiness > 88;
      const low = p.energy < 38;
      const near = !!o.cursorNear;
      const moving = !!o.cursorMoving;
      const idleLong = !!o.idleLong;
      const bottom = !!o.cursorBottom;
      const recentFollow = !!o.recentFollow;
      const W = {
        walk: 14 * (0.4 + e) * rw * (idleLong ? 0.4 : 1) * (low ? 0.55 : 1),
        run: (low ? 0 : 2.2) * e * e * (0.4 + h) * rw,
        jump: (low ? 0 : 1.2) * e * (0.4 + h) * rw,
        follow: recentFollow ? 0 : ((near && moving ? 22 : near ? 7 : 0) + (bottom && moving ? 14 : 0)) * a * rw,
        sit: 26 + 12 * s + (idleLong ? 16 : 0) + hun * 8,
        lie: 7 + 20 * s + (idleLong ? 12 : 0) + (low ? 10 : 0),
        idle: 7,
        look: 5, tilt: 2.2, meow: 1.5 + 5 * a * (idleLong ? 1.8 : 0.4) + hun * 6,
        tailflick: 2.4, watch: 9 + 12 * a + (near ? 16 : 0),
        wink: 1.2 + 2 * a, shy: 1.6 + 2.5 * a, blush: 1.2 + 2 * a, hearts: 0.8 + 3 * a * h, sleepy: 8 * s + (idleLong ? 8 : 0) + (low ? 8 : 0),
        happyFace: 2 + 3 * h,
        wave: 1.4 + 2.5 * a + (near ? 3 : 0) + (idleLong ? 2 : 0),
        box: 1.2 + 2 * s + (idleLong ? 3 : 0) + (low ? 2 : 0),
        peek: 1.5 + 2 * a + (near ? 2.5 : 0),
        butterfly: 1.6 + 2 * h * (0.4 + e),
        back: 1.4 + 3 * (1 - a) + 2 * (1 - h) + (idleLong ? 2 : 0),
        groom: 8 + 2 * (1 - h),
        stretch: 4 + 6 * s,
        yawn: 16 * s * s + (idleLong ? 18 : 0) + (low ? 10 : 0),
        sleep: exhausted ? 80 : (s > 0.5 || e < 0.28 || idleLong) ? 4 + 30 * s * s + 16 * (1 - e) + (idleLong ? 20 : 0) : 0.15,
        paws: (low ? 0.4 : 1) * 4 * h * (0.3 + e) * (near && moving ? 1.4 : 0.5),
        tail: (low ? 0 : 1) * 3.2 * h * e,
        roll: (low ? 0 : 1) * 2.2 * h * (0.4 + a),
        bat: near && moving && !low ? 10 * e * (0.4 + h) : 0,
        hop: (low ? 0 : 1) * 2.5 * h * e,
        pounce: (low ? 0 : 1) * 2.2 * e * (0.35 + h) * rw,
        zoomies: (low ? 0 : 1) * 1.6 * e * e * (0.4 + h) * rw,
        stalk: (low ? 0 : 1) * 2.4 * e * (0.3 + a) * rw,
        wiggle: (low ? 0 : 1) * 2 * h * (0.35 + a),
        scratchPlay: (low ? 0 : 1) * 2.2 * h * (0.4 + e),
        yarn: (low ? 0 : 1) * 2.4 * h * (0.4 + e),
        reach: (low ? 0.3 : 1) * 2.2 * a * (near ? 1.6 : 0.6) * (0.4 + h),
        ball: o.hasBall ? (40 * e + 10) : 0,
        attention: idleLong && !exhausted ? (10 + 18 * (1 - a) + 8 * (1 - h)) : (near && a > 0.55 ? 4 : 0),
      };
      if (exhausted) {
        for (const k of ['run', 'jump', 'paws', 'tail', 'roll', 'follow', 'ball', 'bat', 'hop', 'pounce', 'zoomies', 'stalk', 'wiggle', 'scratchPlay', 'yarn', 'reach', 'attention', 'wave', 'butterfly']) W[k] = 0;
        W.walk *= 0.15;
      }
      if (hun > 0.7) { W.meow += 10; W.walk *= 0.7; W.ball *= 0.4; }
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

    start(cat, id) {
      const W = PC.world, k = cat.k, env = cat.env;
      const e = env.pers.energy;
      const slow = e < 38 ? 0.72 : e > 75 ? 1.08 : 1;
      const farX = (min, max) => W.clampX(cat.x + (Math.random() < 0.5 ? -1 : 1) * rand(min, max) * k, 90 * k);
      switch (id) {
        case 'walk': { const tx = farX(180, 800); return cat.go('WALK', { tx, ty: W.randomY(tx), speedMul: rand(0.75, 1.05) * slow }); }
        case 'run': { const tx = farX(500, 1500); return cat.go('RUN', { tx, ty: W.randomY(tx), speedMul: rand(0.8, 1.1) }); }
        case 'jump': return cat.go('JUMP', { h: rand(60, 110), dx: rand(-170, 170), next: null });
        case 'follow': this.lastFollowAt = Date.now(); return cat.go('WALK', { follow: true, off: pick([-1, 1]) * rand(70, 130) * k, stop: 90, maxT: 7, speedMul: 0.95 * slow });
        case 'attention': {
          this.lastFollowAt = Date.now();
          const c = env.cursor || {};
          if (c.active && Math.hypot((c.x || 0) - cat.x, (c.y || 0) - cat.y) < 160 * k) {
            return cat.go('IDLE', { act: Math.random() < 0.55 ? 'wave' : 'meow' });
          }
          return cat.go('WALK', { follow: true, off: pick([-1, 1]) * rand(50, 100) * k, stop: 80, maxT: 8, speedMul: 0.9 * slow });
        }
        case 'sit': return cat.go('SIT', { act: 'sit' });
        case 'lie': return cat.go('SIT', { act: 'lie', dur: rand(7, 16) });
        case 'idle': return cat.go('IDLE', { act: 'stand' });
        case 'look': case 'tilt': case 'meow': case 'tailflick': case 'watch':
        case 'wink': case 'shy': case 'blush': case 'hearts': case 'sleepy':
        case 'wave': case 'box': case 'butterfly': case 'back': return cat.go('IDLE', { act: id });
        case 'peek': {
          // Walk to one desk edge (above taskbar) and peek inward from that same side
          const prefer = Math.abs(cat.x - W._disp(cat.x).work.x) < W._disp(cat.x).work.w * 0.5 ? 1 : -1;
          const side = Math.random() < 0.7 ? prefer : -prefer; // usually the farther / other side
          const edge = W.sideEdge(cat.x, side, 44 * k);
          return cat.go('PLAY', { act: 'peek', side: edge.side, tx: edge.x, ty: edge.y, dur: rand(5.5, 9) });
        }
        case 'happyFace': return cat.go('IDLE', { act: 'happy' });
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
        case 'yarn': return cat.go('PLAY', { act: 'yarn' });
        case 'reach': return cat.go('PLAY', { act: 'reach' });
        case 'ball': this.lastBallAt = Date.now(); return cat.go('PLAY', { act: 'ball' });
      }
      return cat.go('SIT', {});
    }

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
      const ball = env.toys && env.toys.ball;
      const ballBusy = ball && (ball.held || Math.abs(ball.vx) + Math.abs(ball.vz) > 40);
      if (ballBusy && env.pers.energy > 16 && !['DRAGGED', 'PETTED', 'SLEEP', 'WAKE'].includes(s)) {
        this.lastBallAt = Date.now();
        cat.go('PLAY', { act: 'ball' });
        return 'ball';
      }
      const id = this.choose(env.pers, {
        randomWalk: env.prefs.randomWalk,
        cursorActive: !!c.active,
        cursorNear: near,
        cursorMoving: !!c.active && (c.speed || 0) > 40,
        cursorBottom: bottom,
        idleLong: !!env.idleLong,
        hasBall: !!ball,
        lastState: s,
        recentFollow: Date.now() - this.lastFollowAt < 22000,
      });
      this.start(cat, id); return id;
    }
  }
  PC.Brain = Brain;
  if (typeof module !== 'undefined') module.exports = Brain;
})(typeof window !== 'undefined' ? window : globalThis);
