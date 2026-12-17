/* Loads the extracted pose PNGs + metadata. Provides per-pixel alpha hit-masks and the
   fur colour around each eye (used to draw blinks / happy eyes that match the artwork). */
(function (g) {
  const PC = (g.PC = g.PC || {});
  const BASE = '../../assets/';
  const POSES = ['sit','stand','walk','run','leap','crouch','loaf','sleep','stretch','yawn','lick','scratch','roll','held','paw','tilt','look','happy','wink','shy','blush','hearts','sleepy','angry','shocked','wave','reach','box','butterfly','back','peek','yarn'];

  const loadImg = (src) => new Promise((res, rej) => {
    const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('missing ' + src)); im.src = src;
  });

  PC.sprites = {
    meta: {}, img: {}, mask: {},
    async load() {
      const meta = await (await fetch(BASE + 'sprites.json')).json();
      this.meta = meta;
      for (const k in meta) meta[k].ax = meta[k].head[0];     // all poses are aligned on the head x
      await Promise.all(POSES.map(async (k) => {
        const im = await loadImg(BASE + 'sprites/' + k + '.png');
        this.img[k] = im;
        const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
        const data = x.getImageData(0, 0, im.width, im.height).data;
        const m = new Uint8Array(im.width * im.height);
        for (let i = 0; i < m.length; i++) m[i] = data[i * 4 + 3] > 40 ? 1 : 0;
        this.mask[k] = { w: im.width, h: im.height, a: m };
        // eye cover colour = average of an annulus of fur around each eye
        for (const e of meta[k].eyes) {
          const R = [], G = [], B = [];
          for (let yy = Math.floor(e[1] - e[2] * 1.7); yy <= e[1] + e[2] * 1.7; yy++) {
            for (let xx = Math.floor(e[0] - e[2] * 1.7); xx <= e[0] + e[2] * 1.7; xx++) {
              if (xx < 0 || yy < 0 || xx >= im.width || yy >= im.height) continue;
              const d = Math.hypot(xx - e[0], yy - e[1]);
              if (d < e[2] * 1.3 || d > e[2] * 1.75) continue;
              const p = (yy * im.width + xx) * 4;
              if (data[p + 3] < 200) continue;
              // skip the near-black eye outline and bright whiskers
              const lum = (data[p] + data[p + 1] + data[p + 2]) / 3;
              if (lum < 70 || lum > 232) continue;
              R.push(data[p]); G.push(data[p + 1]); B.push(data[p + 2]);
            }
          }
          const med = (a) => { a.sort((x, y) => x - y); return a[a.length >> 1]; };
          e.fur = R.length ? `rgb(${med(R)},${med(G)},${med(B)})` : '#4a4048';
        }
      }));
    },
    hit(k, u, v) {
      const m = this.mask[k]; if (!m) return false;
      const x = Math.round(u), y = Math.round(v);
      if (x < 0 || y < 0 || x >= m.w || y >= m.h) return false;
      return m.a[y * m.w + x] === 1;
    },
    hitNear(k, u, v, pad) {
      const step = Math.max(1, Math.floor(pad / 4));
      for (let dy = -pad; dy <= pad; dy += step) for (let dx = -pad; dx <= pad; dx += step) if (this.hit(k, u + dx, v + dy)) return true;
      return false;
    },
    // which body part is at native sprite coords (u,v)?
    region(k, u, v) {
      const m = this.meta[k]; const [hx, hy, rawHr] = m.head;
      // Clamp head radius so wide/new poses don't mark the whole body as "head"
      // (that made every drag pet instead of pick-up).
      const hr = Math.min(rawHr, Math.min(m.w, m.h) * 0.30, 70);
      if (Math.hypot(u - hx, v - hy) <= hr) return 'head';
      const lying = m.h / m.w < 0.78;
      const tl = m.tail < 0;                                  // tail on the left of the native sprite
      const tailZone = lying ? 0.24 : (m.facing === 0 ? 0.2 : 0.28);
      if ((tl && u < m.w * tailZone) || (!tl && u > m.w * (1 - tailZone))) return (lying || v > m.h * 0.3) ? 'tail' : 'body';
      if (v > m.h * 0.84) return 'paws';
      if (lying) return 'belly';
      if (v > m.h * 0.42 && u > m.w * 0.3 && u < m.w * 0.72) return 'belly';
      return 'body';
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
