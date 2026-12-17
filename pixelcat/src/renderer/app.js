/* Glue: input -> cat, render loop, persistence, menu actions. */
(function (g) {
  const PC = g.PC; const { rand, pick, clamp } = PC;
  const $ = (id) => document.getElementById(id);

  // In a plain browser (tests) there is no Electron bridge: use an in-memory stand-in.
  const api = g.petAPI || {
    loadStore: async () => ({ prefs: { size: 1, speed: 1, randomWalk: true, alwaysOnTop: true, sound: true, volume: 0.6, autoStart: false, multiMonitor: true, notifications: true, notifyFreq: 'normal' }, pet: null }),
    savePrefs() {}, savePet() {}, setIgnore() {}, setFocusable() {}, hide() {}, quit() {}, info: async () => ({}),
    notify() {}, reportError() {},
    onCursor() {}, onLayout() {}, onCommand() {}, getLayout: async () => null,
  };

  const app = (PC.app = { api, prefs: null, pers: null, cat: null, brain: new PC.Brain(), notify: new PC.Notify(), pending: null, paused: false, carrying: false });
  const IDLE_SLEEP_SEC = 50;

  async function main() {
    const store = await api.loadStore();
    app.prefs = Object.assign({ notifications: true, notifyFreq: 'normal', randomWalk: true, sound: true, volume: 0.6 }, store.prefs || {});
    app.pers = new PC.Personality(store.pet);
    try {
      await PC.sprites.load();
    } catch (e) {
      api.reportError('Could not load cat sprites: ' + (e && e.message ? e.message : e));
      throw e;
    }
    PC.initToyArt();
    PC.audio.enabled = !!app.prefs.sound; PC.audio.volume = app.prefs.volume; PC.audio.init().catch(() => {});

    const canvas = $('c'), ctx = canvas.getContext('2d'); let dpr = 1, prevBox = null;
    const resize = () => {
      dpr = g.devicePixelRatio || 1; canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
      canvas.style.width = innerWidth + 'px'; canvas.style.height = innerHeight + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); prevBox = null;
      PC.world.setView(innerWidth, innerHeight);
    };
    g.addEventListener('resize', resize); resize();

    const cur = { x: -9999, y: -9999, active: false, speed: 0, lastT: performance.now(), lastMove: 0 };
    const toys = PC.toys;
    const env = { cursor: cur, prefs: app.prefs, pers: app.pers, toys, sfx: (n, o) => PC.audio.play(n, o), idleLong: false };
    const cat = (app.cat = new PC.Cat(env));
    function placeOnFloor() {
      const d0 = PC.world.displays[0];
      if (!Number.isFinite(cat.x) || cat.x < d0.x - 50 || cat.x > d0.x + d0.w + 50) {
        cat.x = d0.work.x + d0.work.w * 0.5;
      }
      cat.x = PC.world.clampX(cat.x, 80);
      cat.y = PC.world.floor(cat.x);
      cat.z = 0;
    }
    placeOnFloor();
    const ui = PC.ui; ui.init(app);
    let lastInteract = performance.now();
    let idleSleepQueued = false;
    let lastPurrAt = 0;
    let wasSleeping = false;
    const touch = () => { lastInteract = performance.now(); idleSleepQueued = false; env.idleLong = false; };

    // --------------------------------------------------------------- layout / commands from main
    api.onLayout((l) => {
      if (l && l.displays) PC.world.setLayout(l.displays);
      resize();
      placeOnFloor();
    });
    if (api.getLayout) {
      api.getLayout().then((l) => {
        if (l && l.displays) { PC.world.setLayout(l.displays); resize(); placeOnFloor(); }
      }).catch(() => {});
    }
    api.onCursor((p) => {
      setCursor(p.x, p.y); passthrough(p.x, p.y, null);
      // Keep picked-up cat glued to the real cursor (fixes invisible offset hit box)
      if ((app.carrying || cat.state === 'DRAGGED') && cat.drag) cat.dragTo(p.x, p.y);
      if (cat.hit(p.x, p.y) || toys.ballHit(p.x, p.y, cat.S)) touch();
    });
    api.onCommand((c) => {
      if (c === 'hidden') { app.paused = true; PC.audio.stopPurr(); }
      else if (c === 'shown') { app.paused = false; last = performance.now(); schedule(); touch(); }
      else if (c === 'callCat') { touch(); const tx = cur.active ? cur.x : home.work.x + home.work.w / 2; queue(() => cat.go('RUN', { tx: PC.world.clampX(tx, 80), ty: PC.world.clampY(tx, cur.y), speedMul: 1.2 })); }
    });

    function setCursor(x, y) {
      const now = performance.now(), dt = Math.max(0.008, (now - cur.lastT) / 1000);
      const moved = Math.hypot(x - cur.x, y - cur.y);
      cur.speed += (moved / dt - cur.speed) * 0.3; cur.x = x; cur.y = y; cur.lastT = now; cur.lastMove = now; cur.active = true;
      // Moving near the cat, or along the bottom strip where it lives, counts as interaction
      const nearCat = Math.hypot(x - cat.x, y - cat.y) < 280 * cat.k;
      const onBottom = PC.world.cursorInBottom(x, y);
      if (moved > 2 && (nearCat || onBottom)) touch();
      // Chase the mouse along the bottom when it drifts away from the cat
      const farX = Math.abs(x - cat.x) > 70 * cat.k;
      const below = y > cat.y - 20 && onBottom;
      if (moved > 3 && onBottom && (farX || below)) maybeChaseBottom(x, y);
    }

    let lastChaseAt = 0;
    function maybeChaseBottom(x, y) {
      if (app.carrying || ui.isOpen() || app.paused || press) return;
      // Don't steal the pointer while the user is trying to click the cat
      if (overCatLoose(x, y)) return;
      const now = performance.now();
      if (now - lastChaseAt < 1800) return;
      const busy = ['DRAGGED', 'JUMP', 'LAND', 'PETTED', 'SLEEP', 'WAKE', 'PLAY'].includes(cat.state);
      if (busy) return;
      if (cat.state === 'WALK' && cat.data && cat.data.follow && Math.abs((cat.data.tx || x) - x) < 80) return;
      if (cat.state === 'RUN' && cat.data && cat.data.follow) return;
      lastChaseAt = now;
      const ty = PC.world.floor(x);
      const far = Math.abs(x - cat.x) > 420 * cat.k;
      cat.go(far ? 'RUN' : 'WALK', {
        follow: true, tx: PC.world.clampX(x, 80), ty,
        off: 0, stop: 50, maxT: 10, speedMul: far ? 1.15 : 1.05,
      });
    }

    function maybeNotify(flag) {
      const msg = app.notify.pick(app.pers, {
        prefs: app.prefs,
        idleLong: env.idleLong,
        hasBall: !!toys.ball,
        justSlept: flag === 'sleep',
        justWoke: flag === 'wake',
        wantPlay: flag === 'play',
      });
      if (msg) api.notify({ title: msg.title, body: msg.body });
    }

    // --------------------------------------------------------------- click-through control
    let ignoring = true, press = null, stickyOver = false; const mouseHist = [];
    const setIgnore = (v) => { if (v !== ignoring) { ignoring = v; api.setIgnore(v); } };
    function overCatLoose(x, y) {
      // Sticky / hysteresis: easier to enter capture than to leave (fixes Windows click race)
      const box = cat.hitBox(stickyOver ? 64 : 48);
      // Extra reach under the paws so the bottom side still registers taps
      const extraDown = 36;
      return x >= box.x && y >= box.y && x <= box.x + box.w && y <= box.y + box.h + extraDown;
    }
    function passthrough(x, y, target) {
      if (ui.isOpen() || press || app.carrying) { stickyOver = true; return setIgnore(false); }
      const overUI = target && target.closest && target.closest('.px');
      const over = overUI || overCatLoose(x, y) || toys.ballHit(x, y, cat.S);
      stickyOver = !!over;
      // Taskbar must stay clickable unless the pointer is actually on the cat
      if (!over && PC.world.inTaskbar(x, y)) return setIgnore(true);
      setIgnore(!over);
    }
    const velocity = () => {
      const now = performance.now(); const h = mouseHist.filter((m) => now - m.t < 110); if (h.length < 2) return { x: 0, y: 0 };
      const a = h[0], b = h[h.length - 1], dt = Math.max(0.016, (b.t - a.t) / 1000); return { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt };
    };

    // --------------------------------------------------------------- mouse
    function finishPress(e, cancel) {
      if (!press) return;
      const p = press; press = null;
      cat.petting = false;
      if (cancel) {
        if (p.mode === 'ball' && toys.ball) { toys.ball.held = false; }
        if (p.mode === 'grab' && cat.state === 'DRAGGED') cat.release(0, 0);
        passthrough(cur.x, cur.y, null);
        return;
      }
      if (p.mode === 'ball') {
        const v = velocity(); const b = toys.ball;
        if (b) { b.held = false; b.vx = v.x * 0.7; b.vy = 0; b.vz = clamp(-v.y * 0.6, -200, 800); b.rest = 0; PC.audio.play('pop', { vol: 0.5 }); }
        return;
      }
      if (p.mode === 'pet') return;
      if (p.mode === 'grab') {
        app.carrying = false;
        const v = velocity();
        if (cat.state === 'DRAGGED') cat.release(v.x, v.y);
        passthrough(cur.x, cur.y, null);
        return;
      }
      reactClick(p.region, p.sx, p.sy);          // plain click
    }
    function clearInputLock() {
      if (press) finishPress(null, true);
      if (app.carrying || cat.state === 'DRAGGED') dropCarry();
      else passthrough(cur.x, cur.y, null);
    }
    g.addEventListener('mousemove', (e) => {
      setCursor(e.clientX, e.clientY); mouseHist.push({ t: performance.now(), x: e.clientX, y: e.clientY }); if (mouseHist.length > 12) mouseHist.shift();
      passthrough(e.clientX, e.clientY, e.target);
      // Recover if mouseup was lost while click-through flipped (fullscreen lock / can't Exit)
      if (press && (e.buttons & 1) === 0) { finishPress(e, false); return; }
      if (app.carrying && cat.state === 'DRAGGED' && cat.drag) cat.dragTo(e.clientX, e.clientY);
      if (!press) return;
      const x = e.clientX, y = e.clientY, dist = Math.hypot(x - press.sx, y - press.sy); press.moved = Math.max(press.moved, dist);
      if (press.mode === 'ball') { holdBall(x, y); return; }
      if (!press.mode && dist > 5) {
        // Head = pet; body/paws/tail/belly = pick up. Long drag from head also picks up.
        const petHead = press.region === 'head' && dist < 70 && cat.state !== 'DRAGGED';
        if (petHead) { press.mode = 'pet'; touch(); if (!(cat.state === 'PETTED' && cat.act === 'pet')) { if (cat.state === 'SLEEP') cat.env.pers.onWake(); cat.go('PETTED', { act: 'pet' }); showTag(2); } }
        else { press.mode = 'grab'; app.carrying = true; setIgnore(false); touch(); cat.pickUp(x, y); }
      }
      if (press.mode === 'pet') { cat.petting = cat.hit(x, y) && cat.regionAt(x, y) === 'head'; cat.petVX = clamp(e.movementX * 60, -900, 900); }
      else if (press.mode === 'grab') cat.dragTo(x, y);
    });
    g.addEventListener('mousedown', (e) => {
      PC.audio.resume(); if (e.button !== 0 || ui.isOpen()) return;
      const x = e.clientX, y = e.clientY;
      if (app.carrying) { dropCarry(); return; }
      // 2nd press of a double-click: purr, then play around the screen
      if (lastClick.t && performance.now() - lastClick.t < 380 && Math.hypot(x - lastClick.x, y - lastClick.y) < 14) { lastClick.t = 0; press = null; doPurrThenPlay(); return; }
      if (toys.ballHit(x, y, cat.S)) { touch(); press = { mode: 'ball', sx: x, sy: y, moved: 0 }; toys.ball.held = true; holdBall(x, y); return; }
      if (!cat.hit(x, y) || ['DRAGGED', 'JUMP'].includes(cat.state)) return;
      touch();
      press = { sx: x, sy: y, t: performance.now(), mode: null, moved: 0, region: cat.regionAt(x, y) };
    });
    const onUp = (e) => { if (e.button != null && e.button !== 0) return; finishPress(e, false); };
    g.addEventListener('mouseup', onUp);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', () => finishPress(null, true));
    window.addEventListener('blur', () => clearInputLock());
    g.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (app.carrying) { dropCarry(); return; }
      if (ui.isOpen()) return;
      if (cat.hit(e.clientX, e.clientY)) { touch(); PC.audio.resume(); ui.openMenu(e.clientX, e.clientY); }
    });
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (app.carrying || (press && press.mode === 'grab')) { e.preventDefault(); clearInputLock(); }
      }
    });
    let lastClick = { t: 0, x: 0, y: 0 };
    function reactClick(region, x, y) {
      const now = performance.now(); const dbl = now - lastClick.t < 380 && Math.hypot(x - lastClick.x, y - lastClick.y) < 14; lastClick = { t: now, x, y };
      if (dbl) { lastClick.t = 0; return doPurrThenPlay(); }
      touch();
      if (cat.state === 'SLEEP') { cat.wake(Math.random() < 0.5 ? 'annoyed' : ''); return; }
      if (['DRAGGED', 'JUMP', 'LAND'].includes(cat.state)) return;
      showTag(2);
      switch (region) {
        case 'head': cat.go('PETTED', { act: 'happy' }); break;
        case 'belly': cat.go('PLAY', { act: pick(['roll', 'wiggle', 'paws', 'hop']) }); break;
        case 'paws': cat.go('PLAY', { act: pick(['paws', 'scratchPlay', 'bat']), dur: 3.2 }); break;
        case 'tail': cat.go('IDLE', { act: 'lookback' }); break;
        default: pick([() => cat.go('SIT', { act: 'sit', dur: 4 }), () => cat.go('IDLE', { act: 'meow' }), () => cat.go('IDLE', { act: 'tilt' }), () => cat.go('STARTLED', { act: 'surprised' })])();
      }
      app.pers.add({ happiness: region === 'tail' ? -1 : 1.5 });
    }
    /** Double-click: short purr, then dash / play around the desktop */
    function doPurrThenPlay() {
      const now = performance.now();
      if (now - lastPurrAt < 2800) return;
      lastPurrAt = now;
      PC.audio.stopPurr();
      touch();
      if (cat.state === 'SLEEP') cat.wake('');
      showTag(2.4);
      queue(() => {
        cat.go('PETTED', { act: 'happy', dur: 1.15 });
        PC.audio.startPurr();
        app.pending = () => {
          PC.audio.stopPurr();
          if (app.paused || app.carrying) return;
          const W = PC.world, k = cat.k;
          const hops = [];
          for (let i = 0; i < 3; i++) {
            const tx = W.clampX(cat.x + (Math.random() < 0.5 ? -1 : 1) * rand(280, 900) * k, 90 * k);
            hops.push({ tx, ty: W.randomY(tx) });
          }
          let i = 0;
          const chain = () => {
            if (i >= hops.length) {
              pick([
                () => cat.go('PLAY', { act: 'paws', dur: 3.2 }),
                () => cat.go('PLAY', { act: 'roll' }),
                () => cat.go('PLAY', { act: 'hop' }),
                () => cat.go('PLAY', { act: 'pounce' }),
                () => cat.go('PLAY', { act: 'wiggle' }),
                () => cat.go('PLAY', { act: 'zoomies' }),
                () => cat.go('PLAY', { act: 'scratchPlay' }),
                () => cat.go('JUMP', { h: rand(70, 110), dx: rand(-140, 140) }),
              ])();
              return;
            }
            const h = hops[i++];
            cat.go(i % 2 ? 'RUN' : 'WALK', { tx: h.tx, ty: h.ty, speedMul: 1.1, maxT: 10 });
            app.pending = () => chain();
          };
          chain();
        };
      });
    }
    app.doPurrThenPlay = doPurrThenPlay;
    app.doRandomCute = doPurrThenPlay;
    function holdBall(x, y) { const b = toys.ball; if (!b) return; const fl = PC.world.floor(x), top = PC.world.bandTop(x); b.x = x; b.y = clamp(y, top, fl); b.z = Math.max(0, b.y - y); b.vx = b.vy = b.vz = 0; }
    function dropCarry() { app.carrying = false; setIgnore(true); const v = velocity(); if (cat.state === 'DRAGGED') cat.release(v.x, v.y); else { cat.drag = null; } }

    // --------------------------------------------------------------- menu actions (all real)
    function queue(fn) {
      if (cat.state === 'SLEEP') { cat.go('WAKE'); app.pending = fn; }
      else if (cat.state === 'DRAGGED' || cat.state === 'WAKE') app.pending = fn;
      else { app.pending = null; fn(); }
    }
    app.queue = queue;
    app.menuAction = (a) => {
      PC.audio.resume(); touch();
      switch (a) {
        case 'pet': queue(() => { showTag(2); cat.go('PETTED', { act: 'menuPet' }); }); break;
        case 'play': queue(() => {
          const s = cat.dir;
          const bx = PC.world.clampX(cat.x + s * 180 * cat.k, 40);
          toys.spawnBall(bx, PC.world.clampY(bx, cat.y), s * -1);
          cat.go('PLAY', { act: 'ball' });
          PC.audio.play('pop');
          app.notify.say(cat, 'Hey, play with me!', true);
          maybeNotify('play');
        }); break;
        case 'feed': queue(() => {
          const bx = PC.world.clampX(cat.x + cat.dir * 220 * cat.k, 70); toys.spawnBowl(bx, PC.world.clampY(bx, cat.y)); PC.audio.play('pop', { rate: 0.7 });
          cat.go('PLAY', { act: 'eat' });
        }); break;
        case 'sleep': if (cat.state !== 'SLEEP') queue(() => cat.go('SLEEP', {})); break;
        case 'wake': if (cat.state === 'SLEEP') { app.pers.onWake(); cat.go('WAKE'); } else { app.pers.add({ sleepiness: -15, energy: 6 }); queue(() => cat.go('STRETCH', {})); } break;
        case 'pickup': queue(() => {
          app.carrying = true; setIgnore(false);
          const px = cur.active ? cur.x : cat.x;
          const py = cur.active ? cur.y : (cat.y - cat.z - 40 * cat.k);
          cat.pickUp(px, py);
        }); break;
        case 'rename': ui.openRename(); break;
        case 'settings': ui.openSettings(); break;
        case 'hide': api.hide(); break;
        case 'exit':
          try { clearInputLock(); } catch (_) {}
          try { ui.closeAll(); } catch (_) {}
          try { setIgnore(true); } catch (_) {}
          app.savePet();
          api.quit();
          break;
      }
    };
    app.prefsChanged = (key) => {
      if (key === 'sound') PC.audio.setEnabled(app.prefs.sound);
      if (key === 'volume') PC.audio.setVolume(app.prefs.volume);
      clearTimeout(app._ps); app._ps = setTimeout(() => api.savePrefs({ ...app.prefs }), 250);
    };
    app.savePet = () => api.savePet(app.pers.serialize());
    app.showTag = (s) => { cat.nameTagT = s; };

    // --------------------------------------------------------------- render
    const full = () => ({ x: 0, y: 0, w: innerWidth, h: innerHeight });
    function render() {
      let box = cat.box(); const add = (b) => { if (b) box = PC.union(box, b); };
      add(PC.fxBox()); add(toys.box(cat.S)); let hb = null;
      if (cat.hand) { const h = cat.headPos(); hb = { x: h.x - 120 * cat.k, y: h.y - 150 * cat.k, w: 240 * cat.k, h: 170 * cat.k }; add(hb); }
      const clear = prevBox ? PC.union(prevBox, box) : full();
      const cx = Math.max(0, Math.floor(clear.x) - 2), cy = Math.max(0, Math.floor(clear.y) - 2);
      const cw = Math.min(innerWidth - cx, Math.ceil(clear.w) + 4), ch = Math.min(innerHeight - cy, Math.ceil(clear.h) + 4);
      ctx.clearRect(cx, cy, cw, ch);
      ctx.save(); ctx.beginPath(); ctx.rect(cx, cy, cw, ch); ctx.clip();
      toys.draw(ctx, cat.S);
      cat.draw(ctx);
      if (cat.hand) { const h = cat.headPos(); const t = cat.hand.t; PC.drawHand(ctx, h.x + Math.sin(t * 4.2) * 22 * cat.k, h.y - 72 * cat.k + Math.abs(Math.sin(t * 8.4)) * 4 * cat.k, cat.S, 0.1 + Math.sin(t * 4.2) * 0.05); }
      PC.drawFx(ctx, cat.S); ctx.restore(); prevBox = box;
      if (cat.nameTagT > 0) { const h = cat.headPos(); ui.showTag(app.pers.name, h.x, h.y - (cat.hand ? 118 : 62) * cat.k); } else ui.hideTag();
    }

    // --------------------------------------------------------------- main loop
    let last = performance.now(), raf = 0, secAcc = 0, saveAcc = 0;
    function step(dt) {
      if (cur.active && performance.now() - cur.lastMove > 20000) cur.active = false;
      cur.speed *= Math.pow(0.05, dt);
      const idleSec = (performance.now() - lastInteract) / 1000;
      env.idleLong = idleSec > IDLE_SLEEP_SEC * 0.55;
      // No mouse interaction for a while → yawn, then sleep
      if (!idleSleepQueued && !app.carrying && !ui.isOpen() && idleSec > IDLE_SLEEP_SEC
          && !['SLEEP', 'WAKE', 'DRAGGED', 'JUMP', 'LAND', 'PETTED'].includes(cat.state)) {
        idleSleepQueued = true;
        queue(() => {
          cat.go('STRETCH', { act: 'yawn', dur: 1.9 });
          app.pending = () => { if (!app.carrying) cat.go('SLEEP', {}); };
        });
      }
      secAcc += dt; if (secAcc >= 1) {
        app.pers.tick(secAcc, {
          sleeping: cat.sleeping,
          moving: cat.state === 'WALK' || cat.state === 'RUN',
          playing: cat.state === 'PLAY',
        }); secAcc = 0;
        if (ui.isOpen()) ui.refreshBars();
        maybeNotify();
        if (Math.random() < 0.12) {
          const line = app.notify.moodLine(app.pers, {
            idleLong: env.idleLong, hasBall: !!toys.ball,
            cursorNear: cur.active && Math.hypot(cur.x - cat.x, cur.y - cat.y) < 220 * cat.k,
          });
          if (line) app.notify.say(cat, line);
        }
      }
      saveAcc += dt; if (saveAcc > 15) { saveAcc = 0; app.savePet(); }
      if (cat.done && !cat.busy) {
        if (app.pending) { const f = app.pending; app.pending = null; f(); } else app.brain.decide(cat);
      }
      cat.update(dt); toys.update(dt, (n) => PC.audio.play(n, { vol: 0.5, minGap: 0.1 })); PC.updateFx(dt);
      if (cat.sleeping && !wasSleeping) maybeNotify('sleep');
      if (!cat.sleeping && wasSleeping) maybeNotify('wake');
      wasSleeping = !!cat.sleeping;
      if (!cat.petting && cat.state !== 'PETTED') PC.audio.stopPurr();
      // Re-evaluate click-through every frame (cursor IPC only fires on move; fixes stuck ignore)
      if (cur.active) passthrough(cur.x, cur.y, null);
    }
    app.step = step; app.render = render;
    function interval() {
      if (cat.state === 'SLEEP' && PC.fxList.length === 0 && !toys.ball) return 1 / 20;
      if ((cat.state === 'SIT' || cat.state === 'IDLE') && !cat.turning && cat.fade >= 1 && !toys.ball && PC.fxList.length === 0) return 1 / 30;
      return 1 / 60;
    }
    function frame(ts) {
      raf = 0; if (app.paused) return;
      const dtms = ts - last;
      if (dtms < interval() * 1000 - 3) { schedule(); return; }
      last = ts; step(dtms / 1000); render(); schedule();
    }
    function schedule() { if (!raf && !app.paused) raf = requestAnimationFrame(frame); }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = performance.now(); schedule(); } });
    g.addEventListener('beforeunload', () => app.savePet());
    app.ready = true; app.schedule = schedule; app.stopLoop = () => { app.paused = true; };
    if (!g.__PC_MANUAL) schedule();
    if (!app.pers.pets && !store.pet) setTimeout(() => { if (cat.state === 'SIT' && !press && !ui.isOpen()) { cat.go('IDLE', { act: 'meow' }); showTag(3); } }, 900);
    function showTag(s) { cat.nameTagT = s; }
  }
  main().catch((e) => {
    console.error('Desktop Cat failed to start', e);
    document.title = 'ERROR ' + e.message;
    try { api.reportError(e && e.message ? e.message : String(e)); } catch (_) {}
  });
})(window);
