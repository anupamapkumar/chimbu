/* The cat: state machine (IDLE, WALK, RUN, SIT, SLEEP, WAKE, JUMP, LAND, PLAY, GROOM, STRETCH,
   PETTED, DRAGGED, STARTLED) + procedural animation on top of the 16 extracted poses. */
(function (g) {
  const PC = (g.PC = g.PC || {});
  const { rand, randi, clamp, pick, ease } = PC;
  const BASE_SCALE = 0.42;                       // sprite scale at "size 100%" (sit pose ~ 100px tall)
  const STATES = ['IDLE', 'WALK', 'RUN', 'SIT', 'SLEEP', 'WAKE', 'JUMP', 'LAND', 'PLAY', 'GROOM', 'STRETCH', 'PETTED', 'DRAGGED', 'STARTLED'];
  const FADE = 0.08;                             // pose cross-fade time (smooth transitions)

  class Cat {
    constructor(env) {
      this.env = env;                            // { cursor:{x,y,active}, prefs, pers, sfx(name,opts), toys }
      this.x = 300; this.y = 600; this.z = 0; this.vx = 0; this.vy = 0; this.vz = 0;
      this.dir = 1; this.turning = null;
      this.state = 'SIT'; this.act = null; this.data = {}; this.t = 0; this.clock = 0; this.done = false;
      this.cur = { pose: 'sit', d: null }; this.prev = null; this.fade = 1;
      this.gaze = { x: 0, y: 0 }; this.blinkAt = 2; this.blinkT = -1;
      this.petting = false; this.petVX = 0; this.petAcc = 0;
      this.hand = null; this.drag = null; this.sleeping = false;
      this.watchPose = 'sit'; this.watchAt = 0; this.stepPhase = 0; this.moved = 0;
      this.lastDesc = null; this.nameTagT = 0;
      this.go('SIT', { act: 'sit', dur: 3 });
    }
    get S() { return BASE_SCALE * this.env.prefs.size; }
    get k() { return this.env.prefs.size; }
    get walkSpeed() { return 215 * this.S * this.env.prefs.speed; }
    get runSpeed() { return 640 * this.S * this.env.prefs.speed; }
    get busy() { return this.state === 'DRAGGED' || (this.state === 'PETTED' && !this.done); }

    // ------------------------------------------------------------ state control
    go(state, arg = {}) {
      if (this.state === 'PETTED' && state !== 'PETTED') PC.audio.stopPurr();
      if (this.state === 'SLEEP') this.sleeping = false;
      this.state = state; this.act = arg.act || null; this.data = arg; this.t = 0; this.done = false;
      this.turning = state === 'DRAGGED' ? null : this.turning;
      if (state === 'SLEEP') this.sleeping = true;
      if (state === 'PETTED') { this.petAcc = 0; }
      const f = this['enter_' + state]; if (f) f.call(this, arg);
    }
    faceDir(d, instant) {
      if (d === this.dir || (this.turning && this.turning.to === d)) return;
      if (instant) { this.dir = d; return; }
      this.turning = { t: 0, to: d };
    }
    setGround(x, y) { this.x = x; this.y = y; this.z = 0; }
    headPos() { const m = PC.sprites.meta[this.cur.pose]; return { x: this.x, y: this.y - this.z - (m ? m.h * 0.66 : 80) * this.S }; }
    // screen-space point for hit testing etc.
    wake(reason) {
      if (this.state === 'SLEEP') { this.env.pers.onWake(); this.go('STARTLED', { act: reason === 'annoyed' ? 'annoyed' : 'surprised', thenWake: true }); }
    }
    dist(tx, ty) { return Math.hypot(tx - this.x, ty - this.y); }

    // ------------------------------------------------------------ main update
    update(dt) {
      dt = Math.min(dt, 0.1);
      this.t += dt; this.clock += dt; this.nameTagT = Math.max(0, this.nameTagT - dt);
      const d = (this.d = { pose: 'sit', dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, eyes: 'auto', look: false, tail: 0, sway: 0 });
      // turning animation (squash to a sliver, flip, expand)
      let turnPausing = false;
      if (this.turning) {
        const T = this.turning; T.t += dt; const p = clamp(T.t / 0.2, 0, 1);
        if (p >= 0.5 && this.dir !== T.to) { this.dir = T.to; }
        d.sx = Math.max(0.1, Math.abs(Math.cos(p * Math.PI)));
        turnPausing = true; if (p >= 1) this.turning = null;
      }
      this.turnPausing = turnPausing;
      const f = this['u_' + this.state]; if (f) f.call(this, dt, d);

      // position sanity: stay on the desktop
      if (this.state !== 'DRAGGED') {
        const m = PC.sprites.meta[d.pose]; const margin = Math.min(90, (m ? m.w : 200) * this.S * 0.4);
        this.x = PC.world.clampX(this.x, margin);
        if (this.z === 0) this.y = PC.world.clampY(this.x, this.y);
      }
      // blinking + eye resolution
      if (d.eyes === 'auto') {
        this.blinkAt -= dt;
        if (this.blinkAt <= 0) { this.blinkT = 0; this.blinkAt = rand(2.2, 5.5); }
        if (this.blinkT >= 0) { this.blinkT += dt; d.eyes = 'closed'; if (this.blinkT > 0.12) this.blinkT = -1; } else d.eyes = 'open';
      }
      // eye gaze follows the cursor
      let gx = 0, gy = 0;
      if (d.look && this.env.cursor.active) {
        const h = this.headPos(); const dx = this.env.cursor.x - h.x, dy = this.env.cursor.y - h.y; const dd = Math.hypot(dx, dy) || 1;
        const sc = Math.min(1, dd / 160); gx = (dx / dd) * sc; gy = (dy / dd) * sc;
        gx *= this.dir * (PC.sprites.meta[d.pose].facing || 1) < 0 ? -1 : 1;        // native-orientation correction
      }
      this.gaze.x += (gx - this.gaze.x) * Math.min(1, dt * 10); this.gaze.y += (gy - this.gaze.y) * Math.min(1, dt * 10);
      d.gaze = (Math.abs(this.gaze.x) + Math.abs(this.gaze.y) > 0.05) ? { x: this.gaze.x, y: this.gaze.y } : null;
      d.t = this.clock;
      // cross-fade to a new pose
      if (d.pose !== this.cur.pose) { if (this.cur.d && this.state !== 'WALK' && this.state !== 'RUN' && this.state !== 'JUMP') { this.prev = { pose: this.cur.pose, d: this.cur.d }; this.fade = 0; } this.cur.pose = d.pose; }
      this.cur.d = d; this.lastDesc = d;
      if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / FADE); if (this.fade >= 1) this.prev = null; }
    }

    draw(ctx) {
      const d = this.cur.d; if (!d) return; const S = this.S;
      const base = (dd) => ({ x: this.x, y: this.y - this.z, dir: this.dir, dx: dd.dx, dy: dd.dy, sx: dd.sx, sy: dd.sy, rot: dd.rot,
        eyes: dd.eyes, gaze: dd.gaze, tail: dd.tail, sway: dd.sway, t: dd.t });
      // soft ground shadow (shrinks while airborne)
      const m = PC.sprites.meta[this.cur.pose]; const sw = (m.w * S * 0.36) * (1 - Math.min(0.45, this.z / 400)); const shx = this.x + (m.w / 2 - m.ax) * (m.facing ? this.dir * m.facing : this.dir) * S;
      ctx.fillStyle = 'rgba(40,30,55,0.20)'; ctx.beginPath(); ctx.ellipse(shx, this.y + 2, sw, Math.max(3, 9 * S / BASE_SCALE * 0.5), 0, 0, 7); ctx.fill();
      if (this.prev && this.prev.d && this.fade < 1) { const o = base(this.prev.d); PC.drawPose(ctx, this.prev.pose, { ...o, dir: this.dir }, S); const c = base(d); c.alpha = this.fade; PC.drawPose(ctx, this.cur.pose, c, S); }
      else PC.drawPose(ctx, this.cur.pose, base(d), S);
    }
    // bounding box (for dirty-rect clearing)
    box() { const S = this.S, r = 380 * S * 1.45; return { x: this.x - r, y: this.y - this.z - r * 1.15 - 70, w: r * 2, h: r * 1.15 + 70 + 40 + this.z * 0 }; }

    // ------------------------------------------------------------ hit testing -> sprite space
    toSprite(px, py) {
      const d = this.cur.d; if (!d) return null; const k = this.cur.pose, m = PC.sprites.meta[k]; if (!m) return null; const S = this.S;
      let x = px - (this.x + d.dx), y = py - (this.y - this.z + d.dy);
      if (d.rot) { const c = Math.cos(-d.rot), s = Math.sin(-d.rot); const nx = x * c - y * s, ny = x * s + y * c; x = nx; y = ny; }
      const flip = (m.facing ? this.dir * m.facing : this.dir) || 1;
      const u = x / (flip * Math.max(0.1, d.sx) * S) + m.ax, v = y / (Math.max(0.1, d.sy) * S) + m.h;
      return { k, u, v, m };
    }
    /** Generous tap target: pixel mask first, then a soft body oval so fluffy poses are easy to click */
    hit(px, py) {
      const s = this.toSprite(px, py);
      if (!s || !s.m) return false;
      // ~12 native px pad so small-scale fur edges still catch clicks
      if (PC.sprites.hitNear(s.k, s.u, s.v, 12)) return true;
      const m = s.m, S = this.S, d = this.cur.d;
      const bw = m.w * S * Math.max(0.1, d.sx) * 0.55;
      const bh = m.h * S * Math.max(0.1, d.sy) * 0.55;
      const cx = this.x + (d.dx || 0);
      const cy = this.y - this.z + (d.dy || 0) - bh * 0.85;
      const dx = (px - cx) / Math.max(8, bw), dy = (py - cy) / Math.max(8, bh);
      return dx * dx + dy * dy <= 1.15;
    }
    regionAt(px, py) {
      const s = this.toSprite(px, py);
      if (!s) return 'body';
      if (PC.sprites.hitNear(s.k, s.u, s.v, 12)) return PC.sprites.region(s.k, s.u, s.v);
      // Outside exact pixels but inside oval: treat upper area as head for petting
      const m = s.m;
      if (s.v < m.h * 0.45) return 'head';
      if (s.v > m.h * 0.8) return 'paws';
      return 'body';
    }

    // ------------------------------------------------------------ helpers for animation
    breathe(d, amp = 0.012, hz = 0.5) { d.sy = (d.sy || 1) * (1 + Math.sin(this.clock * Math.PI * 2 * hz) * amp); }
    sfx(n, o) { this.env.sfx(n, o); }
    /** look-at-cursor pose logic shared by IDLE/SIT: picks sit/look/tilt/paw with hysteresis */
    watchCursor(d, dt, allowPaw) {
      const c = this.env.cursor; d.look = true;
      if (!c.active) { d.pose = 'sit'; return; }
      const h = this.headPos(), dx = c.x - h.x, dy = c.y - h.y, k = this.k, dist = Math.hypot(dx, dy);
      if (Math.abs(dx) > 70 * k) this.faceDir(dx > 0 ? 1 : -1);
      this.watchAt -= dt;
      if (this.watchAt <= 0) {
        // Longer hold times so the cat does not thrash between poses while you work
        this.watchAt = rand(1.6, 3.2);
        if (dist > 900 * k) this.watchPose = 'sit';
        else if (allowPaw && dist < 190 * k && c.speed > 55 && Math.random() < 0.28) { this.watchPose = 'paw'; this.watchAt = rand(1.0, 1.8); }
        else if (dy < -90 * k && Math.abs(dx) < 420 * k && Math.random() < 0.55) this.watchPose = 'look';
        else if (Math.abs(dx) < 300 * k && Math.random() < 0.22) this.watchPose = 'tilt';
        else this.watchPose = 'sit';
      }
      d.pose = this.watchPose;
      if (d.pose === 'paw') d.rot = Math.sin(this.clock * 9) * 0.03;
    }
    dust(n = 4) { for (let i = 0; i < n; i++) PC.fx('dot', this.x + rand(-30, 30) * this.k, this.y - 4, { vx: rand(-60, 60), vy: rand(-30, -10), life: 0.5, size: 0.7 }); }
    bubble(kind, ox = 0, oy = 0, o = {}) { const h = this.headPos(); PC.fx(kind, h.x + ox * this.k + (o.side ? this.dir * 30 * this.k : 0), h.y - 44 * this.k + oy, o); }

    // ================================================================== STATES
    // ---------------------------------------------------------------- SIT
    enter_SIT(a) { this.data.dur = a.dur || rand(4, 11); this.act = a.act || (Math.random() < 0.2 ? 'lie' : 'sit'); }
    u_SIT(dt, d) {
      if (this.act === 'lie') { d.pose = 'loaf'; d.eyes = 'auto'; this.breathe(d, 0.014, 0.4); d.tail = 0.15; d.look = this.env.cursor.active && this.t % 6 < 3; }
      else {
        this.watchCursor(d, dt, true); this.breathe(d); d.tail = d.pose === 'sit' ? 0.22 : 0;
        if (this.env.pers.mood === 'happy' && Math.random() < dt * 0.03) this.bubble('note', 20, 0, { life: 1.4 });
      }
      if (this.t > this.data.dur) this.done = true;
    }
    // ---------------------------------------------------------------- IDLE (stand-up behaviours)
    enter_IDLE(a) {
      this.act = a.act || pick(['stand', 'look', 'tilt', 'meow', 'tailflick', 'watch']);
      const durs = { stand: [2, 5], look: [3.2, 4.5], tilt: [2, 3], meow: [1.4, 1.6], tailflick: [2.5, 4], watch: [4, 9], lookback: [1.8, 2.4] };
      this.data.dur = a.dur || rand(...(durs[this.act] || [2, 4])); this.data.n = 0;
      if (this.act === 'meow') { this.data.fired = false; }
    }
    u_IDLE(dt, d) {
      const A = this.act;
      if (A === 'stand') { d.pose = 'stand'; d.tail = 0.35; this.breathe(d); d.look = true; }
      else if (A === 'look') {                       // stand and look around
        d.pose = 'stand'; d.tail = 0.25; d.look = false;
        const step = Math.floor(this.t / 1.05); if (step !== this.data.n && step < 4) { this.data.n = step; this.faceDir(step % 2 ? -1 : 1); if (Math.random() < 0.4) this.bubble('quest', 10, 0, { life: 1 }); }
        d.dy = -Math.abs(Math.sin(this.t * 3)) * 0.8;
      }
      else if (A === 'tilt') { d.pose = 'tilt'; d.rot = Math.sin(this.t * 3.2) * 0.07; d.look = true; if (!this.data.q) { this.data.q = 1; this.bubble('quest', 24, 0, { life: 1.2 }); } }
      else if (A === 'meow') {
        d.pose = this.t > 0.2 && this.t < 1.1 ? 'yawn' : 'sit'; d.look = true;
        if (this.t > 0.2 && !this.data.fired) { this.data.fired = true; PC.audio.meow(); this.bubble('text', 20, 4, { text: pick(['mew!', 'meow~', 'mrrp?']), life: 1.2, vy: -18 }); }
        d.sy = 1 + (this.t > 0.2 && this.t < 1.1 ? Math.sin((this.t - 0.2) / 0.9 * Math.PI) * 0.04 : 0);
      }
      else if (A === 'tailflick') { d.pose = 'sit'; d.tail = 1.2; this.breathe(d); d.rot = Math.sin(this.t * 4) * 0.01; d.look = false; if (this.t > 0.8 && this.t < 0.9) this.faceDir(-this.dir); }
      else if (A === 'lookback') {                   // tail touched: turn around and look back
        d.pose = 'stand'; d.tail = 1.4; if (this.t < 0.05 && !this.data.f) { this.data.f = 1; this.faceDir(-this.dir); this.bubble('quest', 10, 0, { life: 1 }); }
        d.look = true;
      }
      else if (A === 'watch') { this.watchCursor(d, dt, true); this.breathe(d); d.tail = 0.3; }
      if (this.t > this.data.dur) this.done = true;
    }
    // ---------------------------------------------------------------- WALK / RUN
    enter_WALK(a) { this.data = Object.assign({ tx: this.x, ty: this.y, speedMul: 1 }, a); this.stride = 0; }
    enter_RUN(a) { this.data = Object.assign({ tx: this.x, ty: this.y, speedMul: 1 }, a); this.stride = 0; this.skid = 0; }
    moveToward(dt, speed, d, run) {
      const D = this.data; let tx = D.tx, ty = D.ty;
      if (D.follow) { tx = this.env.cursor.x + (D.off || 0); ty = PC.world.clampY(tx, this.env.cursor.y + 10); }
      const dx = tx - this.x, dy = ty - this.y; const dist = Math.hypot(dx, dy);
      const stop = D.follow ? (D.stop || 90) * this.k : 10;
      if (dist <= stop || (D.follow && Math.abs(dx) <= stop && Math.abs(dy) < 60)) { return true; }
      if (Math.abs(dx) > 14) this.faceDir(dx > 0 ? 1 : -1);
      if (this.turnPausing) return false;
      const step = Math.min(dist, speed * dt); this.x += (dx / dist) * step; this.y += (dy / dist) * step * 0.6; this.moved += step;
      return false;
    }
    u_WALK(dt, d) {
      const sp = this.walkSpeed * this.data.speedMul;
      if (this.turnPausing) { d.pose = 'stand'; return; }
      const arrived = this.moveToward(dt, sp, d, false);
      const rate = sp / (62 * this.S);             // strides per second follow the speed
      const prevP = this.stride; this.stride += dt * rate;
      const ph = this.stride % 1; d.pose = ph < 0.5 ? 'walk' : 'stand';
      d.dy = -Math.abs(Math.sin(this.stride * Math.PI * 2)) * 2.4 * this.k; d.rot = Math.sin(this.stride * Math.PI * 2) * 0.012; d.tail = 0.5; d.look = false;
      if (Math.floor(prevP * 2) !== Math.floor(this.stride * 2)) this.sfx('step', { vol: 0.1, rate: rand(0.9, 1.1), minGap: 0.1 });
      if (arrived || this.t > (this.data.maxT || 40)) this.done = true;
    }
    u_RUN(dt, d) {
      const sp = this.runSpeed * this.data.speedMul;
      if (this.turnPausing) { d.pose = 'crouch'; return; }
      if (this.skid > 0) { this.skid -= dt; d.pose = 'crouch'; d.sx = 1.08; d.sy = 0.92; this.x += this.dir * sp * 0.35 * dt * (this.skid / 0.3); if (this.skid <= 0) this.done = true; return; }
      const arrived = this.moveToward(dt, sp, d, true);
      const rate = 3.1 * this.env.prefs.speed; const prevP = this.stride; this.stride += dt * rate; const ph = this.stride % 1;
      d.pose = ph < 0.25 ? 'run' : ph < 0.5 ? 'leap' : ph < 0.75 ? 'run' : 'crouch';
      d.dy = -Math.sin(this.stride * Math.PI * 2 * 0.5) * 5 * this.k; d.rot = Math.sin(this.stride * Math.PI * 2) * 0.03; d.tail = 0.9; d.sx = 1 + 0.03 * Math.sin(this.stride * 12);
      if (Math.floor(prevP * 2) !== Math.floor(this.stride * 2)) { this.sfx('step', { vol: 0.1, rate: rand(1, 1.25), minGap: 0.06 }); if (Math.random() < 0.5) this.sfx('bell', { vol: 0.35, rate: rand(0.9, 1.2), minGap: 0.25 }); }
      if (arrived) { this.skid = 0.3; this.dust(5); }
      else if (this.t > (this.data.maxT || 25)) this.done = true;
    }
    // ---------------------------------------------------------------- SLEEP / WAKE
    enter_SLEEP(a) { this.data.dur = a.dur || rand(25, 80); this.zAt = 0.5; }
    u_SLEEP(dt, d) {
      if (this.t < 0.9) { d.pose = this.t < 0.45 ? 'sit' : 'loaf'; d.eyes = this.t < 0.45 ? 'auto' : 'half'; d.sy = 1 - 0.03 * ease.sin01(this.t / 0.9); d.look = false; }
      else if (this.t < 1.6) { d.pose = 'loaf'; d.eyes = 'closed'; this.breathe(d, 0.02, 0.35); }
      else {
        d.pose = 'sleep'; this.breathe(d, 0.028, 0.32); d.sx = 1 + Math.sin(this.clock * 2.0) * 0.004; d.look = false;
        this.zAt -= dt; if (this.zAt <= 0) { this.zAt = rand(1.4, 2.2); this.bubble('z', 30, 14, { vx: 14, vy: -22, life: 2.2, size: 1 + Math.random() * 0.4 }); }
      }
      if (this.t > this.data.dur) this.done = true;
    }
    u_WAKE(dt, d) {
      if (this.t < 0.7) { d.pose = 'loaf'; d.eyes = this.t < 0.3 ? 'closed' : 'half'; d.sy = 1 + 0.02 * Math.sin(this.t * 6); }
      else if (this.t < 2.2) { d.pose = 'yawn'; const p = (this.t - 0.7) / 1.5; d.sy = 1 + 0.05 * ease.sin01(p); d.sx = 1 - 0.02 * ease.sin01(p); if (!this.data.y) { this.data.y = 1; this.bubble('text', 24, 6, { text: 'yaaawn', life: 1.4, vy: -14 }); } }
      else { this.done = true; }
    }
    // ---------------------------------------------------------------- STRETCH
    enter_STRETCH(a) { this.data.dur = a.dur || 2.6; this.act = a.act || 'stretch'; }
    u_STRETCH(dt, d) {
      if (this.act === 'yawn') {                    // sleepy yawn
        const p = this.t / this.data.dur; d.pose = 'yawn'; d.sy = 1 + 0.05 * ease.sin01(p); d.sx = 1 - 0.02 * ease.sin01(p); d.rot = 0.0;
        if (!this.data.y) { this.data.y = 1; this.bubble('text', 24, 6, { text: 'yaaawn', life: 1.4, vy: -14 }); }
        if (this.t > this.data.dur) this.done = true; return;
      }
      d.pose = 'stretch'; const p = this.t / this.data.dur;
      d.sx = 1 + 0.07 * ease.sin01(p); d.sy = 1 - 0.04 * ease.sin01(p); d.tail = 0.5; d.dx = Math.sin(this.t * 14) * 0.6 * ease.sin01(p);
      d.eyes = 'closed';
      if (this.t > this.data.dur) this.done = true;
    }
    // ---------------------------------------------------------------- JUMP / LAND
    enter_JUMP(a) {
      this.data = Object.assign({ h: rand(70, 130), dx: rand(-160, 160) }, a); this.phase = 'crouch'; this.data.h *= this.k; this.data.dx *= this.k;
      if (Math.abs(this.data.dx) > 20) this.faceDir(this.data.dx > 0 ? 1 : -1);
    }
    u_JUMP(dt, d) {
      const g = 2300 * this.k;
      if (this.phase === 'crouch') {
        if (this.turnPausing) { d.pose = 'crouch'; return; }
        const p = clamp(this.t / 0.24, 0, 1); d.pose = 'crouch'; d.sy = 1 - 0.14 * ease.out(p); d.sx = 1 + 0.08 * p; d.dy = 2 * p; d.tail = 0.8;
        if (p >= 1) { this.phase = 'air'; this.vz = Math.sqrt(2 * g * this.data.h); const air = 2 * this.vz / g; this.vx = this.data.dx / air; this.sfx('bell', { vol: 0.5 }); PC.fx('dot', this.x, this.y, { life: 0.3, vy: -10 }); }
      } else {
        this.vz -= g * dt; this.z += this.vz * dt; this.x += this.vx * dt;
        const rising = this.vz > 0; const near = this.z < 24 * this.k && !rising;
        d.pose = near ? 'crouch' : 'leap'; d.rot = clamp(-this.vz / 2600, -0.12, 0.2) * this.dir; d.sy = rising ? 1.05 : 1; d.sx = rising ? 0.97 : 1; d.tail = 0.7;
        if (this.z <= 0 && !rising) { this.z = 0; this.vz = 0; this.go('LAND', { next: this.data.next, big: this.data.h > 110 * this.k }); }
      }
    }
    enter_LAND(a) { this.dust(a.big ? 7 : 4); this.sfx('step', { vol: 0.1, rate: 0.8 }); if (a.big) this.sfx('bell', { vol: 0.4, rate: 0.9 }); }
    u_LAND(dt, d) {
      const dur = this.data.big ? 0.42 : 0.3; const p = clamp(this.t / dur, 0, 1);
      d.pose = 'crouch'; const sq = Math.sin(p * Math.PI) * (this.data.big ? 0.2 : 0.13); d.sy = 1 - sq * (p < 0.5 ? 1 : 0.9); d.sx = 1 + sq * 0.8; d.tail = 0.6;
      if (this.t > dur) { this.done = true; }
    }
    // ---------------------------------------------------------------- GROOM
    enter_GROOM(a) { this.act = a.act || pick(['lick', 'ears', 'wash']); this.data.dur = a.dur || rand(5, 9); }
    u_GROOM(dt, d) {
      const A = this.act, t = this.t; d.look = false;
      if (A === 'lick') {                           // lick its paws
        const ph = (t * 1.6) % 1; d.pose = ph < 0.78 ? 'lick' : 'sit'; d.dy = d.pose === 'lick' ? Math.sin(t * 9) * 1.1 : 0; d.sy = 1 + Math.sin(t * 9) * 0.006; d.eyes = d.pose === 'lick' ? 'closed' : 'auto';
      } else if (A === 'ears') {                    // scratch behind an ear
        const ph = (t * 1.2) % 1; d.pose = ph < 0.7 ? 'scratch' : 'sit'; d.rot = d.pose === 'scratch' ? Math.sin(t * 22) * 0.025 : 0; d.eyes = d.pose === 'scratch' ? 'happy' : 'auto';
      } else {                                      // full wash
        const ph = (t * 0.9) % 2; d.pose = ph < 0.9 ? 'lick' : ph < 1.1 ? 'sit' : ph < 1.9 ? 'scratch' : 'sit';
        d.rot = d.pose === 'scratch' ? Math.sin(t * 22) * 0.025 : 0; d.dy = d.pose === 'lick' ? Math.sin(t * 9) : 0; d.eyes = d.pose === 'sit' ? 'auto' : 'closed';
      }
      if (this.t > this.data.dur) this.done = true;
    }
    // ---------------------------------------------------------------- PLAY (paws, tail, roll, bat, hop, pounce, zoomies, stalk, wiggle, scratchPlay, ball, food)
    enter_PLAY(a) {
      this.act = a.act || pick(['paws', 'tail', 'roll', 'hop', 'pounce', 'zoomies', 'stalk', 'wiggle', 'scratchPlay']);
      this.data = Object.assign({ n: 0 }, a); this.act = this.act;
      const durs = {
        paws: [4, 7], tail: [3.2, 4.4], roll: [3.4, 5], bat: [3, 5],
        hop: [3.2, 4.8], pounce: [2.8, 3.6], zoomies: [4.5, 7], stalk: [4, 6.5],
        wiggle: [2.8, 4.2], scratchPlay: [3.5, 5.5], ball: [60, 60], eat: [30, 30],
      };
      this.data.dur = a.dur || rand(...(durs[this.act] || [3, 5]));
      this.phase = 'go'; this.hits = 0; this.pt = 0; this.pCounter = 0;
      if (this.act === 'tail') this.data.spinAt = 0;
      if (this.act === 'zoomies') {
        const W = PC.world, k = this.k;
        this.data.legs = [];
        for (let i = 0; i < 4; i++) {
          const tx = W.clampX(this.x + (Math.random() < 0.5 ? -1 : 1) * rand(220, 700) * k, 90 * k);
          this.data.legs.push({ tx, ty: W.randomY(tx) });
        }
        this.data.leg = 0;
      }
      if (this.act === 'stalk') {
        const W = PC.world, k = this.k;
        this.data.tx = W.clampX(this.x + this.dir * rand(160, 320) * k, 90 * k);
        this.data.ty = W.randomY(this.data.tx);
      }
      if (this.act === 'pounce' || this.act === 'hop') this.phase = 'ready';
    }
    u_PLAY(dt, d) {
      const A = this.act, t = this.t, k = this.k;
      if (A === 'paws') {                           // bat at the air / play with its paws
        const ph = (t * 2.3) % 1; d.pose = ph < 0.5 ? 'paw' : 'sit'; d.rot = d.pose === 'paw' ? Math.sin(t * 14) * 0.04 : 0; d.look = true; d.eyes = 'open';
        if (Math.floor(t * 2.3) !== this.pCounter) { this.pCounter = Math.floor(t * 2.3); if (Math.random() < 0.4) this.sfx('chirp', { vol: 0.3, rate: rand(0.8, 1.3), minGap: 0.4 }); }
        this.env.pers.onPlay(dt);
      } else if (A === 'tail') {                    // chase its own tail
        d.pose = Math.floor(t * 4) % 2 ? 'sit' : 'stand'; d.look = false; d.tail = 1.5; d.rot = Math.sin(t * 9) * 0.05;
        if (t - this.data.spinAt > 0.34 && !this.turning) { this.data.spinAt = t; this.faceDir(-this.dir); if (Math.random() < 0.25) PC.fx('star', this.x + rand(-20, 20) * k, this.y - 90 * k, { life: 0.7, vy: -30, size: 0.7 }); }
        d.dy = -Math.abs(Math.sin(t * 8)) * 1.5; this.env.pers.onPlay(dt);
      } else if (A === 'roll') {                    // belly up, wiggle
        const p = t / this.data.dur; const on = p > 0.12 && p < 0.88;
        d.pose = on ? 'roll' : 'sit'; d.rot = on ? Math.sin(t * 7) * 0.08 : 0; d.sy = on ? 1 + Math.sin(t * 7) * 0.02 : 1; d.eyes = on ? 'open' : 'auto'; d.tail = on ? 1 : 0.3;
        if (on && Math.random() < dt * 1.4) this.bubble('heart', rand(-20, 20), 20, { life: 1.2 });
        this.env.pers.onPlay(dt * 0.5);
      } else if (A === 'bat') {
        this.watchCursor(d, dt, true); d.pose = Math.sin(t * 8) > 0 ? 'paw' : d.pose; d.tail = 0.9;
        if (Math.random() < dt * 1.5) this.sfx('chirp', { vol: 0.25, rate: rand(1, 1.4), minGap: 0.35 });
        this.env.pers.onPlay(dt * 0.6);
      } else if (A === 'hop') {                     // bouncy little hops in place
        this.playHop(dt, d);
      } else if (A === 'pounce') {                  // crouch-wiggle then leap forward
        this.playPounce(dt, d);
      } else if (A === 'zoomies') {                 // short frantic dashes
        this.playZoomies(dt, d);
      } else if (A === 'stalk') {                   // sneak, then pounce
        this.playStalk(dt, d);
      } else if (A === 'wiggle') {                  // happy butt-wiggle / stretch play
        const ph = (t * 3.2) % 1;
        d.pose = ph < 0.55 ? 'stretch' : 'sit'; d.tail = 1.3; d.look = true; d.eyes = 'happy';
        d.sx = 1 + Math.sin(t * 11) * 0.05; d.sy = 1 - Math.sin(t * 11) * 0.03;
        d.dx = Math.sin(t * 14) * 2.2 * k; d.rot = Math.sin(t * 10) * 0.04;
        if (Math.random() < dt * 2) this.bubble('star', rand(-16, 16), rand(-4, 12), { life: 0.7, size: 0.65 });
        this.env.pers.onPlay(dt * 0.7);
      } else if (A === 'scratchPlay') {             // playful floor scratch / dig
        const ph = (t * 2.1) % 1;
        d.pose = ph < 0.65 ? 'scratch' : 'crouch'; d.look = false; d.tail = 0.8;
        d.rot = d.pose === 'scratch' ? Math.sin(t * 26) * 0.035 : 0;
        d.dx = Math.sin(t * 18) * 1.4 * k; d.eyes = d.pose === 'scratch' ? 'happy' : 'open';
        if (Math.floor(t * 2.1) !== this.pCounter) {
          this.pCounter = Math.floor(t * 2.1);
          this.sfx('step', { vol: 0.1, rate: rand(1.1, 1.4), minGap: 0.12 });
          if (Math.random() < 0.45) this.dust(2);
        }
        this.env.pers.onPlay(dt * 0.75);
      } else if (A === 'ball') this.playBall(dt, d);
      else if (A === 'eat') this.eatFood(dt, d);
      if (A !== 'ball' && A !== 'eat' && A !== 'zoomies' && A !== 'stalk' && A !== 'pounce' && A !== 'hop' && t > this.data.dur) this.done = true;
    }
    playHop(dt, d) {
      const k = this.k, g = 2400 * k;
      if (this.phase === 'ready') {
        const p = clamp(this.t / 0.18, 0, 1); d.pose = 'crouch'; d.sy = 1 - 0.12 * p; d.sx = 1 + 0.07 * p; d.tail = 1;
        if (p >= 1) { this.phase = 'air'; this.vz = Math.sqrt(2 * g * rand(28, 48) * k); this.vx = this.dir * rand(40, 90) * k; this.sfx('bell', { vol: 0.35, rate: rand(1.1, 1.35), minGap: 0.2 }); }
      } else if (this.phase === 'air') {
        this.vz -= g * dt; this.z += this.vz * dt; this.x += this.vx * dt;
        d.pose = this.vz > 0 ? 'leap' : 'crouch'; d.tail = 1.1; d.eyes = 'happy'; d.rot = clamp(-this.vz / 3200, -0.1, 0.15) * this.dir;
        if (this.z <= 0 && this.vz <= 0) {
          this.z = 0; this.vz = 0; this.vx = 0; this.dust(2); this.sfx('step', { vol: 0.1, rate: 1.1, minGap: 0.08 });
          this.data.n = (this.data.n || 0) + 1;
          if (this.data.n >= 3 || this.t > this.data.dur) this.done = true;
          else { this.phase = 'ready'; this.t = 0; if (Math.random() < 0.4) this.faceDir(-this.dir); }
        }
      }
      this.env.pers.onPlay(dt);
    }
    playPounce(dt, d) {
      const k = this.k, g = 2500 * k;
      if (this.phase === 'ready') {
        const p = clamp(this.t / 0.55, 0, 1); d.pose = 'crouch'; d.sy = 1 - 0.14 * p; d.sx = 1 + 0.1 * p;
        d.dx = Math.sin(this.t * 40) * 1.6 * k * p; d.tail = 1.4; d.look = true; d.eyes = 'open';
        if (p >= 1) {
          this.phase = 'air'; this.vz = Math.sqrt(2 * g * rand(70, 110) * k); this.vx = this.dir * rand(220, 380) * k;
          this.sfx('bell', { vol: 0.55 }); this.bubble('bang', 20, -4, { life: 0.55 });
        }
      } else if (this.phase === 'air') {
        this.vz -= g * dt; this.z += this.vz * dt; this.x += this.vx * dt; this.vx *= Math.pow(0.55, dt);
        d.pose = this.z > 18 * k ? 'leap' : 'crouch'; d.tail = 1.2; d.rot = clamp(-this.vz / 2800, -0.15, 0.2) * this.dir;
        if (this.z <= 0 && this.vz <= 0) {
          this.z = 0; this.vz = 0; this.vx = 0; this.dust(5); this.sfx('pop', { vol: 0.5 }); this.sfx('step', { vol: 0.1, rate: 0.85 });
          this.phase = 'land'; this.pt = 0;
        }
      } else {
        this.pt += dt; const p = clamp(this.pt / 0.28, 0, 1);
        d.pose = 'crouch'; d.sy = 1 - 0.12 * Math.sin(p * Math.PI); d.sx = 1 + 0.08 * Math.sin(p * Math.PI); d.tail = 0.7;
        if (this.pt > 0.35) { this.env.pers.onPlay(0.4); this.done = true; }
      }
    }
    playZoomies(dt, d) {
      const legs = this.data.legs || [], k = this.k;
      if (this.data.leg >= legs.length) { this.done = true; d.pose = 'sit'; return; }
      const goal = legs[this.data.leg], dx = goal.tx - this.x, dy = goal.ty - this.y, dist = Math.hypot(dx, dy);
      if (Math.abs(dx) > 12) this.faceDir(dx > 0 ? 1 : -1);
      if (this.turnPausing) { d.pose = 'crouch'; return; }
      if (dist < 18) {
        this.data.leg++; this.dust(3); this.sfx('bell', { vol: 0.3, rate: rand(1, 1.3), minGap: 0.15 });
        if (this.data.leg >= legs.length) { this.done = true; d.pose = 'sit'; this.env.pers.onPlay(0.5); return; }
      } else {
        const sp = this.runSpeed * 1.05; const step = Math.min(dist, sp * dt);
        this.x += (dx / dist) * step; this.y += (dy / dist) * step * 0.65;
        this.stride = (this.stride || 0) + dt * 3.4; const ph = this.stride % 1;
        d.pose = ph < 0.25 ? 'run' : ph < 0.5 ? 'leap' : ph < 0.75 ? 'run' : 'crouch';
        d.dy = -Math.abs(Math.sin(this.stride * Math.PI * 2)) * 3 * k; d.tail = 1.2; d.eyes = 'happy';
        if (Math.floor((this.stride - dt * 3.4) * 2) !== Math.floor(this.stride * 2)) this.sfx('step', { vol: 0.1, rate: rand(1.05, 1.3), minGap: 0.05 });
      }
      if (this.t > this.data.dur + 2) this.done = true;
      this.env.pers.onPlay(dt);
    }
    playStalk(dt, d) {
      const k = this.k, tx = this.data.tx, ty = this.data.ty, dx = tx - this.x, dy = ty - this.y, dist = Math.hypot(dx, dy);
      if (this.phase === 'go') {
        if (Math.abs(dx) > 10) this.faceDir(dx > 0 ? 1 : -1);
        if (this.turnPausing) { d.pose = 'crouch'; return; }
        if (dist < 28) { this.phase = 'ready'; this.pt = 0; this.t = 0; return; }
        const sp = this.walkSpeed * 0.55; const step = Math.min(dist, sp * dt);
        this.x += (dx / dist) * step; this.y += (dy / dist) * step * 0.5;
        d.pose = 'crouch'; d.sy = 0.94; d.sx = 1.04; d.tail = 0.4; d.look = true; d.dx = Math.sin(this.t * 6) * 0.6 * k;
        if (this.t > this.data.dur) this.done = true;
        this.env.pers.onPlay(dt * 0.4);
      } else if (this.phase === 'ready') {
        this.pt += dt; d.pose = 'crouch'; d.sy = 0.9; d.tail = 1.3; d.dx = Math.sin(this.pt * 45) * 1.5 * k; d.look = true;
        if (this.pt > 0.45) { this.phase = 'air'; this.pt = 0; const g = 2500 * k; this.vz = Math.sqrt(2 * g * 85 * k); this.vx = this.dir * 300 * k; this.sfx('bell', { vol: 0.5 }); }
      } else if (this.phase === 'air') {
        const g = 2500 * k; this.vz -= g * dt; this.z += this.vz * dt; this.x += this.vx * dt;
        d.pose = 'leap'; d.tail = 1.2; d.eyes = 'open';
        if (this.z <= 0 && this.vz <= 0) {
          this.z = 0; this.vz = 0; this.vx = 0; this.dust(4); this.sfx('pop', { vol: 0.45 });
          this.bubble('star', 10, 8, { life: 0.7 }); this.env.pers.onPlay(0.5); this.done = true;
        }
      }
    }
    playBall(dt, d) {
      const b = this.env.toys.ball, k = this.k; this.pt += dt;
      if (!b) { d.pose = 'sit'; this.done = true; return; }
      this.env.pers.onPlay(dt * 0.8);
      const dx = b.x - this.x, dy = b.y - this.y, close = Math.abs(dx) < 80 * k && Math.abs(dy) < 40 * k;
      if (this.phase === 'go' || this.phase === 'chase') {
        const fast = Math.abs(dx) > 260 * k; const sp = (fast ? this.runSpeed : this.walkSpeed * 1.7) * 0.9;
        if (Math.abs(dx) > 14) this.faceDir(dx > 0 ? 1 : -1);
        if (this.turnPausing) { d.pose = 'stand'; return; }
        if (close && b.z < 60 * k) { this.phase = 'pounce'; this.pt = 0; this.sfx('bell', { vol: 0.4 }); }
        else {
          const dist = Math.hypot(dx - this.dir * 60 * k, dy); const step = Math.min(dist, sp * dt);
          if (dist > 4) { this.x += ((dx - this.dir * 60 * k) / dist) * step; this.y += (dy / dist) * step * 0.7; }
          this.stride = (this.stride || 0) + dt * (fast ? 3.1 : 2); const ph = this.stride % 1;
          d.pose = fast ? (ph < 0.3 ? 'run' : ph < 0.5 ? 'leap' : ph < 0.8 ? 'run' : 'crouch') : (ph < 0.5 ? 'walk' : 'stand');
          d.dy = -Math.abs(Math.sin(this.stride * Math.PI * 2)) * 2.5 * k; d.tail = 0.9; d.look = true;
          if (Math.floor((this.stride - dt * (fast ? 3.1 : 2)) * 2) !== Math.floor(this.stride * 2)) this.sfx('step', { vol: 0.1, minGap: 0.08 });
          if (b.rest > 2.6 && this.hits >= 2) { this.done = true; }
          if (this.pt > 50) this.done = true;
        }
      } else if (this.phase === 'pounce') {         // wiggle, then swat
        const p = this.pt;
        if (p < 0.28) { d.pose = 'crouch'; d.sy = 1 - 0.1 * (p / 0.28); d.dx = Math.sin(p * 60) * 1.1 * k; d.look = true; d.tail = 1.2; }
        else if (p < 0.5) {
          d.pose = 'leap'; d.dy = -6 * k; d.sx = 1.05;
          if (!this.data.hit) { this.data.hit = true; this.hits++; this.sfx('pop', { vol: 0.8, rate: rand(0.9, 1.3) }); b.vx = this.dir * rand(260, 520) * k; b.vy = rand(-90, 90) * k; b.vz = rand(260, 480) * k; b.rest = 0; this.bubble('star', 20, 10, { life: 0.6, size: 0.8 }); }
        } else { this.data.hit = false; this.phase = 'chase'; this.pt = 0; }
      }
      if (this.pt > 90) this.done = true;
    }
    eatFood(dt, d) {
      const bw = this.env.toys.bowl, k = this.k;
      if (!bw) { d.pose = 'sit'; this.done = true; return; }
      const goalX = bw.x - 36 * k * (bw.x > this.x ? 1 : -1) * 0 + (this.x < bw.x ? -48 * k : 48 * k); const dx = goalX - this.x, dy = bw.y + 4 - this.y;
      if (this.phase === 'go') {
        const dist = Math.hypot(dx, dy);
        if (dist < 10) { this.phase = 'eat'; this.pt = 0; this.faceDir(bw.x > this.x ? 1 : -1); return; }
        const sp = (dist > 300 * k ? this.runSpeed * 0.6 : this.walkSpeed * 1.6);
        if (Math.abs(dx) > 12) this.faceDir(dx > 0 ? 1 : -1);
        if (this.turnPausing) { d.pose = 'stand'; return; }
        const step = Math.min(dist, sp * dt); this.x += dx / dist * step; this.y += dy / dist * step * 0.7;
        this.stride = (this.stride || 0) + dt * 2.4; d.pose = this.stride % 1 < 0.5 ? 'walk' : 'stand'; d.dy = -Math.abs(Math.sin(this.stride * Math.PI * 2)) * 2 * k; d.tail = 0.9; d.look = false;
        if (this.t > 25) { this.done = true; }
      } else if (this.phase === 'eat') {
        this.pt += dt; d.pose = 'crouch'; d.dy = Math.abs(Math.sin(this.pt * 10)) * 2.2 * k; d.sy = 1 - 0.02 * Math.sin(this.pt * 10); d.tail = 0.6; d.eyes = 'happy';
        if (Math.floor(this.pt * 3) !== this.data.n) { this.data.n = Math.floor(this.pt * 3); this.sfx('munch', { vol: 0.7, rate: rand(0.9, 1.15) }); }
        bw.food -= dt / 4.6; if (Math.random() < dt * 1.2) this.bubble('heart', rand(-10, 10), 14, { life: 1.1, size: 0.8 });
        if (bw.food <= 0) { bw.food = 0; this.phase = 'lickLips'; this.pt = 0; this.env.pers.onFeed(); this.sfx('chirp', { vol: 0.5 }); }
      } else {
        this.pt += dt; d.pose = this.pt % 0.7 < 0.45 ? 'lick' : 'sit'; d.eyes = 'closed'; d.dy = Math.sin(this.pt * 9) * 0.8;
        if (this.pt > 2.4) { this.env.toys.bowl = null; this.done = true; }
      }
    }
    // ---------------------------------------------------------------- PETTED
    enter_PETTED(a) {
      this.act = a.act || 'pet'; this.data = Object.assign({ idle: 0 }, a); this.data.dur = a.dur || (this.act === 'happy' ? 1.7 : this.act === 'menuPet' ? 3.6 : 999);
      this.heartAt = 0;
      if (this.act !== 'happy') PC.audio.startPurr(); else this.sfx('chirp', { vol: 0.5 });
      this.env.pers.onPetStart(); if (this.act === 'menuPet') this.hand = { t: 0 };
    }
    u_PETTED(dt, d) {
      d.pose = 'sit'; d.eyes = 'happy'; d.tail = 0.7; d.look = false;
      const A = this.act; let sway = 0;
      if (A === 'pet') {
        if (this.petting) { this.data.idle = 0; this.petAcc += dt; this.env.pers.onPet(dt); } else this.data.idle += dt;
        sway = clamp(this.petVX * 0.05, -9, 9) + Math.sin(this.t * 3.2) * 2.2; this.petVX *= Math.pow(0.02, dt);
        this.breathe(d, 0.012, 1.6); d.dy = -Math.abs(Math.sin(this.t * 2.6)) * 0.7;
        if (this.data.idle > 1.5 || this.t > 90) { this.done = true; }
      } else if (A === 'happy') {
        const hop = this.t < 0.7 ? Math.abs(Math.sin(this.t * 9)) * 7 * this.k : 0; d.dy = -hop; sway = Math.sin(this.t * 8) * 4; d.tail = 1.2;
        this.env.pers.onPet(dt * 0.5); if (this.t > this.data.dur) this.done = true;
      } else if (A === 'menuPet') {
        if (!this.hand) this.hand = { t: this.t }; this.hand.t += dt; sway = Math.sin(this.t * 4.2) * 7; this.breathe(d, 0.012, 1.6); this.env.pers.onPet(dt * 0.8);
        if (this.t > this.data.dur) { this.hand = null; this.done = true; }
      }
      d.sway = sway;
      this.heartAt -= dt; if (this.heartAt <= 0 && (A !== 'pet' || this.petting || this.data.idle < 0.6)) { this.heartAt = rand(0.28, 0.6); this.bubble('heart', rand(-26, 26), rand(-4, 10), { life: 1.4, size: rand(0.8, 1.2) }); }
      if (this.done) PC.audio.stopPurr();
    }
    // ---------------------------------------------------------------- DRAGGED (picked up) + falling
    enter_DRAGGED(a) {
      this.phase = 'held'; this.data = a; this.vx = 0; this.vz = 0; this.heldRot = 0; this.lastDX = 0; this.ft = 0;
      this.loveAt = 0;
      this.sfx('meow1', { vol: 0.55, rate: 1.25, minGap: 0.4 });
      // Burst of love on pickup
      for (let i = 0; i < 6; i++) {
        this.bubble('heart', rand(-36, 36), rand(-10, 30), { life: rand(1.2, 1.8), size: rand(0.85, 1.35), vx: rand(-40, 40), vy: rand(-70, -30) });
      }
    }
    dragTo(px, py) { this.drag.tx = px; this.drag.ty = py; }
    pickUp(px, py) {
      const s = this.toSprite(px, py); const m = PC.sprites.meta[this.cur.pose];
      this.drag = { ox: this.x - px, oy: (this.y - this.z) - py, tx: px, ty: py, sxp: this.x, syp: this.y - this.z, hist: [] };
      this.go('DRAGGED', {});
    }
    release(vx, vy) {
      if (this.state !== 'DRAGGED' || this.phase !== 'held') return;
      const sy = this.y - this.z, x = this.x; const top = PC.world.bandTop(x), fl = PC.world.floor(x);
      const gy = sy >= top ? clamp(sy, top, fl) : rand(top, fl);       // lands inside the floor band
      this.y = gy; this.z = Math.max(0, gy - sy); this.vx = clamp(vx * 0.5, -900, 900) * 1; this.vz = clamp(-vy * 0.4, -600, 900); this.phase = 'fall'; this.ft = 0; this.bounces = 0;
      this.drag = null; this.env.pers.onDropped();
      if (this.z > 30) this.bubble('bang', 30, -4, { life: 0.8 });
    }
    u_DRAGGED(dt, d) {
      const g = 2600 * this.k;
      if (this.phase === 'held') {
        const D = this.drag; if (!D) return;
        const nx = D.tx + D.ox, ny = D.ty + D.oy; const vx = (nx - this.x) / Math.max(dt, 1e-3);
        this.x += (nx - this.x) * Math.min(1, dt * 22); const sy = this.y - this.z; const nsy = sy + (ny - sy) * Math.min(1, dt * 22);
        this.z = Math.max(0, this.y - nsy); if (nsy > this.y) this.y = nsy, this.z = 0;       // dragging down moves the ground reference too
        this.heldRot += (clamp(vx * 0.0006, -0.5, 0.5) - this.heldRot) * Math.min(1, dt * 8);
        D.hist.push({ t: this.clock, x: D.tx, y: D.ty }); while (D.hist.length > 6) D.hist.shift();
        // Only the held pose (roll rotated 270°) — no hands, extra love hearts while carried
        d.pose = 'held';
        d.rot = this.heldRot + Math.sin(this.t * 4.5) * 0.06;
        d.sy = 1.04 + Math.sin(this.t * 6.5) * 0.02;
        d.sx = 0.98;
        d.dy = Math.sin(this.t * 5.5) * 2 * this.k;
        d.dx = Math.sin(this.t * 6.5) * 1.2 * this.k;
        d.eyes = 'happy';
        d.tail = 1.1; d.look = false;
        this.loveAt = (this.loveAt || 0) - dt;
        if (this.loveAt <= 0) {
          this.loveAt = rand(0.12, 0.28);
          this.bubble('heart', rand(-40, 40), rand(-16, 36), {
            life: rand(1.1, 1.7), size: rand(0.75, 1.4),
            vx: rand(-55, 55), vy: rand(-90, -35),
          });
          if (Math.random() < 0.35) this.bubble('heart', rand(-24, 24), rand(0, 20), { life: 1.3, size: rand(0.6, 1.0), vy: -50 });
          if (Math.random() < 0.2) this.bubble('star', rand(-20, 20), rand(-8, 24), { life: 0.8, size: 0.7, vy: -40 });
        }
        this.env.pers.onPet(dt * 0.35);
      } else {
        this.ft += dt; this.vz -= g * dt; this.z += this.vz * dt; this.x += this.vx * dt; this.vx *= Math.pow(0.5, dt);
        d.pose = 'leap'; d.rot = clamp(-this.vz / 3000, -0.2, 0.25) * this.dir; d.eyes = 'open'; d.tail = 1.2;
        if (this.z <= 0) {
          this.z = 0;
          if (-this.vz > 520 * this.k && this.bounces < 2) { this.vz = -this.vz * 0.32; this.bounces++; this.sfx('pop', { vol: 0.6 }); this.dust(3); }
          else { this.vz = 0; this.go('LAND', { big: this.ft > 0.5, fromDrop: true }); }
        }
      }
    }
    // ---------------------------------------------------------------- STARTLED
    enter_STARTLED(a) {
      this.act = a.act || pick(['startled', 'surprised', 'annoyed']);
      this.data = Object.assign({}, a); this.data.dur = this.act === 'startled' ? 1.5 : this.act === 'annoyed' ? 2.3 : 1.2; this.vz = 0;
      if (this.act === 'startled') { this.vz = 520 * this.k; this.vx = -this.dir * 110 * this.k; this.bubble('bang', 30, -6, { life: 0.9 }); this.sfx('meow2', { vol: 0.55, rate: 1.35, minGap: 0.3 }); this.sfx('bell', { vol: 0.4 }); }
      else if (this.act === 'surprised') { this.bubble('bang', 30, -6, { life: 0.9 }); this.sfx('chirp', { vol: 0.4, rate: 1.4 }); }
      else this.bubble('anger', 26, -2, { life: 1.4 });
      this.env.pers.onStartled();
    }
    u_STARTLED(dt, d) {
      const A = this.act, t = this.t;
      if (A === 'startled') {                       // fur-puff leap backwards
        const g = 2400 * this.k; if (this.z > 0 || this.vz > 0) { this.vz -= g * dt; this.z += this.vz * dt; this.x += this.vx * dt; if (this.z <= 0) { this.z = 0; this.vz = 0; this.vx = 0; this.dust(3); } }
        d.pose = this.z > 3 ? 'leap' : 'crouch'; const puff = this.z > 0 ? 1.1 : 1 + 0.06 * Math.max(0, 1 - t / 0.8); d.sx = puff; d.sy = puff; d.rot = -0.12 * this.dir * (this.z > 0 ? 1 : 0); d.eyes = 'open'; d.tail = 1.6; d.dx = this.z > 0 ? 0 : Math.sin(t * 40) * 1.2;
      } else if (A === 'surprised') { d.pose = 'stand'; const p = ease.outBack(clamp(t / 0.18, 0, 1)); d.sy = 1 + 0.07 * p * (t < 0.8 ? 1 : 0); d.sx = 1 - 0.03 * p; d.dy = -3 * k0(this) * (t < 0.2 ? 1 : 0); d.eyes = 'open'; d.look = true; d.tail = 0.3; }
      else { d.pose = 'sit'; d.eyes = 'half'; d.tail = 1.7; d.look = false; d.rot = Math.sin(t * 20) * 0.01; d.sx = 1.02; if (t > 1.1 && !this.turning && !this.data.t) { this.data.t = 1; this.faceDir(-this.dir); } }
      if (t > this.data.dur) { if (this.data.thenWake) this.go('WAKE'); else this.done = true; }
    }
  }
  function k0(c) { return c.k; }
  Cat.STATES = STATES;
  PC.Cat = Cat;
})(typeof window !== 'undefined' ? window : globalThis);
