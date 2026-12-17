// Runs src/main.js against a fake `electron` module to check startup wiring (not real Electron).
const Module = require('module'); const assert = require('assert'); const os = require('os'), fs = require('fs'), path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-')); const log = []; const ipc = {}, handlers = {}; let ready; const readyP = new Promise((r) => (ready = r));
const dsp = (x, y, w, h, wy, wh) => ({ bounds: { x, y, width: w, height: h }, workArea: { x, y, width: w, height: wy ? wh : h - 40 } });
const displays = [dsp(0, 0, 1920, 1080), dsp(-1280, 100, 1280, 1024)];
class Win { constructor(o) { this.o = o; log.push(['win', o]); this.wc = { send: (...a) => log.push(['send', ...a]), on() {}, }; this.webContents = this.wc; this.b = { ...o }; }
  setIgnoreMouseEvents(...a) { log.push(['ignore', ...a]); } setAlwaysOnTop(...a) { log.push(['top', ...a]); } setVisibleOnAllWorkspaces() {} setPosition() {} setSize() {}
  loadURL(u) { log.push(['url', u]); } once(e, f) { if (e === 'ready-to-show') setTimeout(f, 0); } on() {} setBounds(b) { this.b = b; log.push(['bounds', b]); } isDestroyed() { return false; } destroy() { log.push(['destroy']); } removeAllListeners() {}
  getBounds() { return this.b; } isVisible() { return true; } showInactive() { log.push(['show']); } hide() {} setFocusable(v) { log.push(['focusable', v]); } focus() {} }
const electron = { app: { requestSingleInstanceLock: () => true, on() {}, whenReady: () => readyP, getPath: () => tmp, isPackaged: false, quit() { log.push(['quit']); }, exit() { log.push(['quit']); }, getVersion: () => '1', setLoginItemSettings: (o) => log.push(['login', o]) },
  BrowserWindow: Win, screen: { getAllDisplays: () => displays, getPrimaryDisplay: () => displays[0], getCursorScreenPoint: () => ({ x: 10, y: 10 }), on() {} },
  ipcMain: { on: (c, f) => (ipc[c] = f), handle: (c, f) => (handlers[c] = f) }, Tray: class { setToolTip() {} setContextMenu() {} on() {} destroy() {} }, Menu: { buildFromTemplate: (t) => t },
  nativeImage: { createFromPath: () => ({}) }, protocol: { registerSchemesAsPrivileged() {}, handle: (s, f) => (electron._h = f) }, net: { fetch: (u) => u } };
const orig = Module._load; Module._load = function (r, ...a) { return r === 'electron' ? electron : orig.call(this, r, ...a); };
require('../src/main.js'); setTimeout(ready, 0); readyP.then(async () => {
  await new Promise((r) => setTimeout(r, 50));
  const w = log.find((l) => l[0] === 'win')[1];
  assert.deepStrictEqual([w.transparent, w.frame, w.alwaysOnTop, w.skipTaskbar, w.focusable], [true, false, true, true, false]);
  assert.strictEqual(w.x, -1280); assert.strictEqual(w.width, 3200); assert.strictEqual(w.y, 0); assert.strictEqual(w.height, 1124);   // spans both monitors
  assert(log.some((l) => l[0] === 'ignore' && l[1] === true), 'starts click-through');
  const lay = log.filter((l) => l[0] === 'send' && l[1] === 'layout').pop()[2]; assert.strictEqual(lay.displays.length, 2); assert.strictEqual(lay.displays[1].x, 0);
  assert.strictEqual(electron._h({ url: 'pixelcat://app/..%2F..%2Fetc%2Fpasswd' }).status, 403, 'path traversal blocked');
  assert.strictEqual(await electron._h({ url: 'pixelcat://app/assets/sprites.json' }).startsWith('file://'), true);
  const st = await handlers['store:load'](); assert.strictEqual(st.prefs.size, 1);
  ipc['store:prefs']({}, { size: 1.5, alwaysOnTop: false, multiMonitor: false }); ipc['store:pet']({}, { name: 'Biscuit' });
  assert(log.some((l) => l[0] === 'top' && l[1] === false), 'always-on-top toggled');
  assert.strictEqual(log.filter((l) => l[0] === 'bounds').pop()[1].width, 1920, 'single-monitor layout applied');
  ipc['win:ignore']({}, false); assert.deepStrictEqual(log.filter((l) => l[0] === 'ignore').pop().slice(1), [false, { forward: true }]);
  ipc['app:quit'](); assert(log.some((l) => l[0] === 'quit'));
  process.emit('beforeExit'); await new Promise((r) => setTimeout(r, 1700));
  const saved = JSON.parse(fs.readFileSync(path.join(tmp, 'pixelcat.json'), 'utf8')); assert.strictEqual(saved.pet.name, 'Biscuit'); assert.strictEqual(saved.prefs.size, 1.5);
  console.log('main.js mock test passed'); process.exit(0);
}).catch((e) => { console.error('FAIL', e); process.exit(1); });
