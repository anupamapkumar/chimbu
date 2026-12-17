/* Screen geometry (multi-monitor floors) + toys (ball, food bowl) + the invisible petting hand. */
(function (g) {
  const PC = (g.PC = g.PC || {});

  const world = (PC.world = {
    displays: [{ x: 0, y: 0, w: 1920, h: 1080, work: { x: 0, y: 0, w: 1920, h: 1040 } }],
    viewW: 0,
    viewH: 0,
    setLayout(ds) { this.displays = ds.length ? ds : this.displays; },
    setView(w, h) { this.viewW = w; this.viewH = h; },
    _disp(x) {
      let best = this.displays[0], bd = Infinity;
      for (const d of this.displays) { const dx = x < d.x ? d.x - x : x > d.x + d.w ? x - d.x - d.w : 0; if (dx < bd) { bd = dx; best = d; } }
      return best;
    },
    // workArea already ends at the taskbar; keep a tiny gap so paws sit on the desk
    taskbarPad: 6,
    taskbarTop(x) {
      const d = this._disp(x);
      return d.work.y + d.work.h;
    },
    screenBottom(x) {
      const d = this._disp(x);
      return d.y + d.h;
    },
    floor(x) {
      const d = this._disp(x);
      const viewH = this.viewH || d.h;
      // If the overlay already stops at the work area, sit on that bottom.
      // If it covers the whole monitor, lift only by the real taskbar height.
      const fullCover = viewH >= d.h - 12;
      const taskbar = Math.max(0, (d.y + d.h) - (d.work.y + d.work.h));
      const lift = fullCover ? Math.max(taskbar, 40) : (this.taskbarPad || 6);
      return Math.max(80, viewH - lift);
    },
    // Use most of the desktop, not a short boxed strip
    bandDepth(x) {
      const d = this._disp(x);
      return Math.min(d.work.h * 0.72, Math.max(280, d.work.h * 0.55));
    },
    bandTop(x) { return this.floor(x) - this.bandDepth(x); },
    inTaskbar(x, y) {
      return y >= this.taskbarTop(x);
    },
    /** true when the pointer is in the lower desk (incl. the strip above the taskbar) */
    cursorInBottom(x, y, pad = 80) {
      const top = this.floor(x) - Math.max(220, this.bandDepth(x) * 0.45) - pad;
      return y >= top && y <= this.screenBottom(x) + 8;
    },
    // merged x-intervals the cat may stand in
    intervals() {
      const iv = this.displays.map((d) => [d.work.x, d.work.x + d.work.w]).sort((a, b) => a[0] - b[0]); const out = [];
      for (const i of iv) { if (out.length && i[0] <= out[out.length - 1][1] + 2) out[out.length - 1][1] = Math.max(out[out.length - 1][1], i[1]); else out.push(i.slice()); }
      return out;
    },
    clampX(x, margin) {
      const iv = this.intervals(); let best = null, bd = Infinity;
      for (const i of iv) { const lo = i[0] + margin, hi = i[1] - margin; const c = PC.clamp(x, lo, Math.max(lo, hi)); const d = Math.abs(c - x); if (d < bd) { bd = d; best = c; } }
      return best == null ? x : best;
    },
    /** Left (-1) or right (+1) desk edge on the monitor under x, above the taskbar strip. */
    sideEdge(x, side, margin = 40) {
      const d = this._disp(x);
      const m = Math.max(18, margin);
      const ex = side < 0 ? d.work.x + m : d.work.x + d.work.w - m;
      return { x: this.clampX(ex, m), y: this.floor(ex), side: side < 0 ? -1 : 1 };
    },
    randomY(x) {
      const fl = this.floor(x), top = this.bandTop(x);
      if (Math.random() < 0.85) return PC.rand(Math.max(top, fl - 48), fl);
      return PC.rand(top, fl);
    },
    clampY(x, y) { return PC.clamp(y, this.bandTop(x), this.floor(x)); },
    randomSpot(margin) {
      const iv = this.intervals(); const tot = iv.reduce((s, i) => s + (i[1] - i[0]), 0); let r = Math.random() * tot, x = iv[0][0];
      for (const i of iv) { const l = i[1] - i[0]; if (r <= l) { x = i[0] + r; break; } r -= l; }
      x = this.clampX(x, margin); return { x, y: PC.rand(this.bandTop(x), this.floor(x)) };
    },
  });

  // ---------------------------------------------------------------- tiny pixel sprites made from strings
  function bitmap(rows, pal, cell) {
    const c = document.createElement('canvas'); c.width = rows[0].length * cell; c.height = rows.length * cell; const x = c.getContext('2d');
    for (let r = 0; r < rows.length; r++) for (let q = 0; q < rows[r].length; q++) { const ch = rows[r][q]; if (pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(q * cell, r * cell, cell, cell); } }
    return c;
  }
  const ART = {
    ball: ['..oooo..', '.orrrro.', 'orwrrrro', 'orrrrrro', 'orrrrrro', 'orrrrrro', '.orrrro.', '..oooo..'],
    yarn: ['..oooo..', '.obbbbo.', 'obwbBbbo', 'obbBbbbo', 'obBbbBbo', 'obbbBbbo', '.obbbbo.', '..oooo..'],
    bowl: ['..............', '..f.fff.ff....', '.fkfkkkkfkf...', 'ooooooooooooo.', 'oPPPPPPPPPPPo.', '.oPPPPPPPPPo..', '..oooooooooo..'],
    fish: ['....oo.....o.', '..ooggoo..oo.', '.ogggggoo.oo.', 'ogkgggggggoo.', '.ogggggoo.oo.', '..ooggoo..oo.', '....oo.....o.'],
    hand: ['....ss........', '..ss.ss.ss....', '.sss.ss.sss...', '.sssssssssss..', '.ssssssssssss.', '..ssssssssss..', '...sssssssss..', '....sssssss...', '.....sssss....'],
    // Cupped hand for picking the cat up (fingers + palm), drawn mirrored for left/right
    handGrip: [
      '......ss......',
      '....ss.ss.s...',
      '...ssssssss...',
      '..sssssssss...',
      '.sssssssssss..',
      'sssssssssssss.',
      '.sssssssssss..',
      '..sssssssss...',
      '...sssssss....',
      '....sssss.....',
    ],
  };
  const PAL = { o: '#3a2a35', r: '#e8566a', w: '#ffd6dc', b: '#6fa8e8', B: '#3f6fb8', f: '#c58b4a', k: '#8a5a2b', P: '#d6769a', g: '#8fc6ee', s: '#f2c19b' };
  PC.toyArt = {};
  PC.initToyArt = function () {
    const cell = 3;
    for (const k of Object.keys(ART)) PC.toyArt[k] = bitmap(ART[k], PAL, cell);
  };

  PC.toys = {
    ball: null, bowl: null,
    spawnBall(x, y, fromSide) {
      const kind = Math.random() < 0.5 ? 'ball' : 'yarn';
      this.ball = { kind, x, y, z: 80, vx: fromSide * PC.rand(120, 260), vy: 0, vz: 160, held: false, spin: 0, rest: 0 };
    },
    spawnBowl(x, y) { this.bowl = { x, y, food: 1, kind: 'fish' }; },
    update(dt, sound) {
      const b = this.ball; if (!b || b.held) return;
      b.vz -= 1700 * dt; b.z += b.vz * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.spin += b.vx * dt * 0.05;
      if (b.z <= 0) { b.z = 0; if (Math.abs(b.vz) > 160) { b.vz = -b.vz * 0.55; b.vx *= 0.85; b.vy *= 0.85; if (sound) sound('pop'); } else { b.vz = 0; b.vx *= Math.pow(0.35, dt); b.vy *= Math.pow(0.35, dt); } }
      const lo = world.clampX(b.x, 14); if (lo !== b.x) { b.x = lo; b.vx *= -0.6; }
      const top = world.bandTop(b.x), fl = world.floor(b.x); if (b.y < top) { b.y = top; b.vy = Math.abs(b.vy) * 0.5; } if (b.y > fl) { b.y = fl; b.vy = -Math.abs(b.vy) * 0.5; }
      b.rest = (Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.vz) < 8 && b.z === 0) ? b.rest + dt : 0;
      if (b.rest > 22) this.ball = null;
    },
    draw(ctx, S) {
      const sc = Math.max(0.6, S * 1.9);
      const bw = this.bowl;
      if (bw) {
        const a = PC.toyArt.bowl; const w = a.width * sc, h = a.height * sc;
        ctx.drawImage(a, bw.x - w / 2, bw.y - h, w, h);
        if (bw.food > 0) { const f = PC.toyArt.fish; const fw = f.width * sc * 0.55, fh = f.height * sc * 0.55; ctx.drawImage(f, bw.x - fw / 2, bw.y - h * 0.62 - fh * 0.5, fw, fh); }
      }
      const b = this.ball;
      if (b) {
        const a = PC.toyArt[b.kind]; const w = a.width * sc, h = a.height * sc;
        ctx.fillStyle = 'rgba(40,30,50,0.25)'; ctx.beginPath(); ctx.ellipse(b.x, b.y, w * 0.42 * (1 - Math.min(0.4, b.z / 300)), h * 0.14, 0, 0, 7); ctx.fill();
        ctx.save(); ctx.translate(b.x, b.y - b.z - h / 2); ctx.rotate(b.spin); ctx.imageSmoothingEnabled = false; ctx.drawImage(a, -w / 2, -h / 2, w, h); ctx.restore();
      }
    },
    box(S) {
      const sc = Math.max(0.6, S * 1.9); let r = null; const add = (x, y, w, h) => { const q = { x, y, w, h }; r = r ? PC.union(r, q) : q; };
      if (this.ball) add(this.ball.x - 40, this.ball.y - this.ball.z - 40, 80, 80 + this.ball.z);
      if (this.bowl) add(this.bowl.x - 60, this.bowl.y - 60, 120, 70);
      return r;
    },
    ballHit(x, y, S) { const b = this.ball; if (!b) return false; const sc = Math.max(0.6, S * 1.9), rad = 12 * sc; return Math.hypot(x - b.x, y - (b.y - b.z - rad)) < rad + 8; },
  };

  // The petting "hand" (used by the menu's Pet action)
  PC.drawHand = function (ctx, x, y, S, rot, flip) {
    const a = PC.toyArt.hand; const sc = Math.max(1, S * 3.2); const w = a.width * sc, h = a.height * sc;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); if (flip) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(a, -w / 2, -h * 0.2, w, h); ctx.restore();
  };

  /** Two hands cupping the cat while it is picked up. */
  PC.drawPickupHands = function (ctx, cat) {
    const a = PC.toyArt.handGrip || PC.toyArt.hand;
    if (!a || !cat) return;
    const S = cat.S, k = cat.k, t = cat.t || 0;
    const sc = Math.max(1.15, S * 3.6);
    const w = a.width * sc, h = a.height * sc;
    const cx = cat.x, cy = cat.y - cat.z - 28 * k;
    const spread = 52 * k + Math.sin(t * 5) * 2 * k;
    const bob = Math.sin(t * 6.5) * 2.5 * k;
    const tilt = (cat.heldRot || 0) * 0.5;
    const drawOne = (side) => {
      ctx.save();
      ctx.translate(cx + side * spread, cy + bob);
      ctx.rotate(tilt + side * 0.22);
      ctx.scale(side < 0 ? -1 : 1, 1);
      ctx.imageSmoothingEnabled = false;
      // palm under the body, fingers curling inward
      ctx.drawImage(a, -w * 0.35, -h * 0.15, w, h);
      ctx.restore();
    };
    drawOne(-1);
    drawOne(1);
  };

  PC.pickupHandsBox = function (cat) {
    if (!cat) return null;
    const k = cat.k, r = 110 * k;
    return { x: cat.x - r, y: cat.y - cat.z - r * 0.7, w: r * 2, h: r * 1.3 };
  };
})(typeof window !== 'undefined' ? window : globalThis);
