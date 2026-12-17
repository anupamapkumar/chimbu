/* DOM UI: right-click menu, settings, rename dialog, name tag. All wired to real actions in app.js. */
(function (g) {
  const PC = (g.PC = g.PC || {});
  const $ = (id) => document.getElementById(id);
  const UI = (PC.ui = {
    app: null,
    init(app) {
      this.app = app;
      $('menu').addEventListener('click', (e) => { const b = e.target.closest('button[data-act]'); if (b) { this.closeAll(); app.menuAction(b.dataset.act); } });
      $('shield').addEventListener('mousedown', (e) => { e.preventDefault(); this.closeAll(); });
      $('shield').addEventListener('contextmenu', (e) => { e.preventDefault(); this.closeAll(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!$('rename').classList.contains('hidden')) this.closeRename(false); else this.closeAll(); } });
      // settings wiring
      const P = app.prefs, bind = (key, fmt) => {
        const el = $('s-' + key); if (!el) return;
        const read = () => el.type === 'checkbox' ? el.checked : (el.tagName === 'SELECT' ? el.value : parseFloat(el.value));
        const apply = () => { P[key] = read(); const v = $('v-' + key); if (v) v.textContent = fmt ? fmt(P[key]) : ''; app.prefsChanged(key); };
        el.addEventListener('input', apply); el.addEventListener('change', apply);
      };
      bind('size', (v) => Math.round(v * 100) + '%'); bind('speed', (v) => v.toFixed(1) + 'x'); bind('volume', (v) => Math.round(v * 100) + '%');
      for (const k of ['randomWalk', 'alwaysOnTop', 'sound', 'notifications', 'notifyFreq', 'autoStart', 'multiMonitor']) bind(k);
      $('s-close').onclick = $('s-done').onclick = () => this.closeAll();
      $('s-reset').onclick = () => { app.pers.add({ happiness: 70 - app.pers.happiness, energy: 90 - app.pers.energy, sleepiness: 15 - app.pers.sleepiness, affection: 50 - app.pers.affection, hunger: 25 - app.pers.hunger }); this.refreshBars(); };
      $('r-ok').onclick = () => this.closeRename(true); $('r-cancel').onclick = () => this.closeRename(false);
      $('r-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') this.closeRename(true); });
    },
    isOpen() { return ['menu', 'settings', 'rename'].some((i) => !$(i).classList.contains('hidden')); },
    refreshBars() {
      const p = this.app.pers; $('m-name').textContent = p.name;
      for (const k of ['happiness', 'energy', 'sleepiness', 'affection', 'hunger']) {
        const el = $('b-' + k); if (el) el.style.setProperty('--v', Math.round(p[k]) + '%');
      }
    },
    openMenu(x, y) {
      this.closeAll(); this.refreshBars();
      const m = $('menu'); m.classList.remove('hidden'); $('shield').classList.remove('hidden');
      const w = m.offsetWidth, h = m.offsetHeight; const W = innerWidth, H = innerHeight;
      m.style.left = Math.max(6, Math.min(W - w - 8, x + 8)) + 'px'; m.style.top = Math.max(6, Math.min(H - h - 8, y - h / 2)) + 'px';
      // wake-up only makes sense when asleep; keep it visible but label it honestly
      m.querySelector('[data-act=wake]').textContent = this.app.cat.state === 'SLEEP' ? 'Wake up' : 'Wake up (perk up)';
      m.querySelector('[data-act=sleep]').textContent = this.app.cat.state === 'SLEEP' ? 'Sleep (already!)' : 'Sleep';
      this.autoClose = setTimeout(() => this.closeAll(), 20000);
    },
    openSettings() {
      this.closeAll(); const P = this.app.prefs;
      for (const k of ['size', 'speed', 'volume']) { $('s-' + k).value = P[k]; $('s-' + k).dispatchEvent(new Event('input')); }
      for (const k of ['randomWalk', 'alwaysOnTop', 'sound', 'notifications', 'autoStart', 'multiMonitor']) $('s-' + k).checked = !!P[k];
      if ($('s-notifyFreq')) $('s-notifyFreq').value = P.notifyFreq || 'normal';
      $('settings').classList.remove('hidden'); $('shield').classList.remove('hidden');
    },
    openRename() {
      this.closeAll(); $('rename').classList.remove('hidden'); $('shield').classList.remove('hidden');
      const i = $('r-input'); i.value = this.app.pers.name; this.app.api.setFocusable(true); setTimeout(() => { i.focus(); i.select(); }, 60);
    },
    closeRename(ok) {
      const i = $('r-input'); if (ok) { const n = i.value.trim().slice(0, 16); if (n) { this.app.pers.name = n; this.app.savePet(); this.app.showTag(2.5); } }
      this.closeAll();
    },
    closeAll() {
      clearTimeout(this.autoClose);
      for (const i of ['menu', 'settings', 'rename', 'shield']) $(i).classList.add('hidden');
      this.app.api.setFocusable(false); this.app.prefsSave && this.app.prefsSave();
    },
    showTag(text, x, y) { const t = $('tag'); t.textContent = text; t.style.left = x + 'px'; t.style.top = y + 'px'; t.classList.remove('hidden'); },
    hideTag() { $('tag').classList.add('hidden'); },
  });
})(typeof window !== 'undefined' ? window : globalThis);
