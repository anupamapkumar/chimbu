/* Low-level drawing: poses (with squash/stretch, strip warps), eye overlays, pixel FX. */
(function (g) {
  const PC = (g.PC = g.PC || {});

  const tailSide = (m) => m.tail;
  const EYE_LINE = '#2a1e22';

  // shared 1:1 buffer used for the tail-wag / head-nuzzle warps (integer pixel copies => no seams)
  const OFF = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const PADX = 26, PADY = 26;
  if (OFF) { OFF.width = 520; OFF.height = 420; }
  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }

  function drawEyes(ctx, k, mode, gaze, swayX) {
    const m = PC.sprites.meta[k]; if (!m.eyes.length || mode === 'open' && !gaze) return;
    const img = PC.sprites.img[k];
    for (const e of m.eyes) {
      const [cx0, cy, r] = e; const cx = cx0 + (swayX ? swayX(cy) : 0);
      if (mode === 'open') {                       // eyes follow the cursor: shift the iris a hair
        ctx.save(); circle(ctx, cx, cy, r * 0.88); ctx.clip();
        ctx.drawImage(img, cx0 - r, cy - r, r * 2, r * 2, cx - r + gaze.x * r * 0.22, cy - r + gaze.y * r * 0.22, r * 2, r * 2);
        ctx.restore(); continue;
      }
      const gr = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 1.18); gr.addColorStop(0, e.fur); gr.addColorStop(0.8, e.fur); gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr; circle(ctx, cx, cy, r * 1.18); ctx.fill();
      ctx.strokeStyle = EYE_LINE; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2.2, r * 0.26);
      ctx.beginPath();
      if (mode === 'closed') ctx.arc(cx, cy - r * 0.35, r * 0.78, Math.PI * 0.12, Math.PI * 0.88);          // ‿ sleepy
      else if (mode === 'happy') ctx.arc(cx, cy + r * 0.5, r * 0.8, Math.PI * 1.13, Math.PI * 1.87);       // ^ happy
      else if (mode === 'half') {                                                                           // lidded / annoyed
        ctx.fillStyle = '#d9cbb8'; ctx.save(); circle(ctx, cx, cy, r * 1.14); ctx.clip();
        ctx.fillRect(cx - r * 1.2, cy - r * 1.2, r * 2.4, r * 1.2); ctx.restore();
        ctx.moveTo(cx - r * 1.05, cy); ctx.lineTo(cx + r * 1.05, cy);
      }
      ctx.stroke();
    }
  }

  /** Draw one pose. o = {x,y,dir,dx,dy,sx,sy,rot,alpha,eyes,gaze,tail,sway,t}  S = global scale */
  PC.drawPose = function (ctx, k, o, S) {
    const img = PC.sprites.img[k], m = PC.sprites.meta[k]; if (!img) return;
    const w = m.w, h = m.h;
    const flip = (m.facing ? o.dir * m.facing : o.dir);
    ctx.save();
    ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    ctx.translate(o.x + (o.dx || 0), o.y + (o.dy || 0));
    if (o.rot) ctx.rotate(o.rot);
    ctx.scale(flip * (o.sx || 1) * S, (o.sy || 1) * S);
    ctx.translate(-m.ax, -h);
    const smooth = (S < 0.9);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = smooth ? 'high' : 'low';
    let swayX = null;
    if ((o.sway || o.tail) && OFF) {
      const ox = OFF.getContext('2d'); ox.imageSmoothingEnabled = false; ox.clearRect(0, 0, OFF.width, OFF.height);
      const step = 3;
      if (o.sway) {
        // head-nuzzle: shear the upper body, anchored at the hips
        const A = o.sway, hh = h * 0.62; swayX = (y) => (y < hh ? A * Math.pow(1 - y / hh, 1.6) : 0);
        for (let y = 0; y < h; y += step) { const hgt = Math.min(step, h - y); ox.drawImage(img, 0, y, w, hgt, PADX + Math.round(swayX(y)), PADY + y, w, hgt); }
      } else {
        const side = tailSide(m), zone = w * 0.32, ph = (o.t || 0) * 7;
        for (let x = 0; x < w; x += step) {
          const wd = Math.min(step, w - x);
          const dist = side < 0 ? Math.max(0, (zone - x) / zone) : Math.max(0, (x - (w - zone)) / zone);
          const off = dist > 0 ? Math.sin(ph - dist * 3.2) * o.tail * dist * dist * 14 : 0;
          ox.drawImage(img, x, 0, wd, h, PADX + x, PADY + Math.round(off), wd, h);
        }
      }
      ctx.drawImage(OFF, 0, 0, w + PADX * 2, h + PADY * 2, -PADX, -PADY, w + PADX * 2, h + PADY * 2);
    } else ctx.drawImage(img, 0, 0);
    drawEyes(ctx, k, o.eyes || 'open', o.gaze, swayX);
    ctx.restore();
  };

  // ---------------------------------------------------------------- pixel FX
  const BMP = {
    heart: ['01010', '11111', '11111', '01110', '00100'],
    bang:  ['010', '010', '010', '000', '010'],
    quest: ['0110', '1001', '0010', '0000', '0010'],
    z:     ['1111', '0010', '0100', '1111'],
    note:  ['0011', '0010', '0110', '1110', '1100'],
    anger: ['10101', '01010', '10101'],
    dot:   ['11', '11'],
    sweat: ['010', '111', '111', '010'],
    star:  ['00100', '01110', '11111', '01110', '00100'],
  };
  const COL = { heart: '#e8566a', bang: '#f2c230', quest: '#8fc6ee', z: '#bcd4ff', note: '#9be39b', anger: '#d93c3c', dot: '#8a7d8a', sweat: '#8fc6ee', star: '#ffe27a' };
  PC.fxList = [];
  PC.fx = function (kind, x, y, o = {}) {
    PC.fxList.push({ kind, x, y, vx: o.vx || 0, vy: o.vy == null ? -26 : o.vy, life: o.life || 1.2, age: 0, size: o.size || 1, text: o.text, wob: Math.random() * 6 });
  };
  PC.updateFx = function (dt) {
    for (const f of PC.fxList) { f.age += dt; f.x += f.vx * dt + Math.sin(f.age * 5 + f.wob) * 6 * dt; f.y += f.vy * dt; }
    PC.fxList = PC.fxList.filter((f) => f.age < f.life);
  };
  PC.drawFx = function (ctx, S) {
    const cell = Math.max(2, Math.round(S * 7));
    for (const f of PC.fxList) {
      const a = f.age < 0.15 ? f.age / 0.15 : Math.min(1, (f.life - f.age) / 0.4);
      ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = COL[f.kind] || '#fff';
      if (f.kind === 'text') { ctx.font = `bold ${cell * 3}px "Courier New", monospace`; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#3a2a35'; ctx.lineWidth = 3; ctx.strokeText(f.text, f.x, f.y); ctx.fillText(f.text, f.x, f.y); continue; }
      const b = BMP[f.kind]; if (!b) continue; const c = cell * f.size;
      for (let r = 0; r < b.length; r++) for (let q = 0; q < b[r].length; q++) if (b[r][q] === '1') ctx.fillRect(Math.round(f.x + q * c), Math.round(f.y + r * c), c, c);
    }
    ctx.globalAlpha = 1;
  };
  PC.fxBox = function () { let b = null; for (const f of PC.fxList) { const r = { x: f.x - 8, y: f.y - 8, w: 90, h: 70 }; b = b ? PC.union(b, r) : r; } return b; };
  PC.union = (a, b) => { const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x + a.w, b.x + b.w), y1 = Math.max(a.y + a.h, b.y + b.h); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; };
})(typeof window !== 'undefined' ? window : globalThis);
