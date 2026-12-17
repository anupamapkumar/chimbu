'use strict';
/**
 * Desktop Cat - main process.
 *
 * One transparent, frameless, always-on-top, click-through overlay window covers the
 * monitor(s). The renderer draws the cat on a canvas and tells us (via IPC) whenever the
 * mouse is over the cat or one of its menus, so we can switch click-through on/off.
 * Everywhere else the window is invisible to the mouse and clicks reach your apps.
 */
const { app, BrowserWindow, screen, ipcMain, Tray, Menu, Notification, nativeImage, protocol, net } = require('electron');
const { pathToFileURL } = require('url');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');          // project root (inside app.asar when packaged)
// Serve the app over a privileged custom scheme: fetch(), audio decoding and CSP all behave
// reliably (they are flaky on file:// pages).
protocol.registerSchemesAsPrivileged([{ scheme: 'pixelcat', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
function registerProtocol() {
  protocol.handle('pixelcat', (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname);
    const file = path.normalize(path.join(ROOT, rel));
    if (!file.startsWith(ROOT + path.sep)) return new Response('forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

const STORE_FILE = () => path.join(app.getPath('userData'), 'pixelcat.json');
const DEFAULT_STORE = {
  prefs: {
    size: 1, speed: 1, randomWalk: true, alwaysOnTop: true, sound: true,
    volume: 0.6, autoStart: false, multiMonitor: true, notifications: true, notifyFreq: 'normal',
  },
  pet: null,
};

let win = null, tray = null, store = null, saveTimer = null, cursorTimer = null;
let lastCursor = { x: -1, y: -1 };
let quitting = false;
let lastNotifyAt = 0;

function notifyIcon() {
  const p256 = path.join(ROOT, 'assets', 'notify-256.png');
  const p = path.join(ROOT, 'assets', 'notify.png');
  const file = fs.existsSync(p256) ? p256 : p;
  try { return nativeImage.createFromPath(file); } catch (_) { return nativeImage.createEmpty(); }
}
function showToast(title, body) {
  if (!Notification.isSupported()) return false;
  if (quitting) return false;
  const n = new Notification({ title: title || 'Desktop Cat', body: body || '', icon: notifyIcon() });
  n.on('click', () => {
    showCat();
    if (win) win.webContents.send('cmd', 'callCat');
  });
  n.show();
  return true;
}

// ---------------------------------------------------------------- storage
function loadStore() {
  try {
    const raw = JSON.parse(fs.readFileSync(STORE_FILE(), 'utf8'));
    return { prefs: { ...DEFAULT_STORE.prefs, ...(raw.prefs || {}) }, pet: raw.pet || null };
  } catch (_) {
    return JSON.parse(JSON.stringify(DEFAULT_STORE));
  }
}
function flushStore() {
  clearTimeout(saveTimer); saveTimer = null;
  try {
    fs.mkdirSync(path.dirname(STORE_FILE()), { recursive: true });
    const tmp = STORE_FILE() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
    fs.renameSync(tmp, STORE_FILE());
  } catch (e) { console.error('save failed', e); }
}
function scheduleSave() { if (!saveTimer) saveTimer = setTimeout(flushStore, 1500); }

// ---------------------------------------------------------------- geometry
function targetDisplays() {
  const all = screen.getAllDisplays();
  return store.prefs.multiMonitor ? all : [screen.getPrimaryDisplay()];
}
function computeLayout() {
  const ds = targetDisplays();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const d of ds) {
    x0 = Math.min(x0, d.bounds.x); y0 = Math.min(y0, d.bounds.y);
    x1 = Math.max(x1, d.bounds.x + d.bounds.width); y1 = Math.max(y1, d.bounds.y + d.bounds.height);
  }
  const bounds = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  // everything below is relative to the window origin so the renderer never needs screen coords
  const displays = ds.map((d) => ({
    x: d.bounds.x - x0, y: d.bounds.y - y0, w: d.bounds.width, h: d.bounds.height,
    work: { x: d.workArea.x - x0, y: d.workArea.y - y0, w: d.workArea.width, h: d.workArea.height },
  }));
  return { bounds, displays };
}
function applyLayout() {
  if (!win) return;
  const { bounds, displays } = computeLayout();
  try { win.setBounds(bounds); } catch (_) {}
  try { win.setPosition(bounds.x, bounds.y); win.setSize(bounds.width, bounds.height); } catch (_) {}
  win.webContents.send('layout', { displays, origin: { x: bounds.x, y: bounds.y } });
}

// ---------------------------------------------------------------- window
function createWindow() {
  const { bounds } = computeLayout();
  win = new BrowserWindow({
    ...bounds,
    transparent: true, frame: false, hasShadow: false, resizable: false, movable: false,
    minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true,
    enableLargerThanScreen: true,
    focusable: false,            // clicking the cat must never steal focus from your work
    alwaysOnTop: store.prefs.alwaysOnTop, show: false, backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      backgroundThrottling: false,
    },
  });
  win.setIgnoreMouseEvents(true, { forward: true });
  setTopLevel(store.prefs.alwaysOnTop);
  win.loadURL('pixelcat://app/src/renderer/index.html');
  win.once('ready-to-show', () => { applyLayout(); win.showInactive(); });
  win.webContents.on('did-finish-load', applyLayout);
  win.webContents.on('did-fail-load', (_e, code, desc) => {
    showToast('Desktop Cat failed', `Could not load UI (${code}): ${desc}`);
  });
  win.webContents.on('render-process-gone', (_e, details) => {
    showToast('Desktop Cat crashed', details && details.reason ? details.reason : 'renderer gone');
  });
  win.on('closed', () => { win = null; });
}
function setTopLevel(on) {
  if (!win) return;
  // screen-saver level keeps the cat above the Windows taskbar
  win.setAlwaysOnTop(!!on, on ? 'screen-saver' : 'normal');
  if (on) {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    try { win.moveTop(); } catch (_) {}
  }
}

// Global cursor position (the overlay can't see the mouse while it is click-through)
function startCursorPolling() {
  cursorTimer = setInterval(() => {
    if (!win || !win.isVisible()) return;
    const p = screen.getCursorScreenPoint();
    // Always send at a low rate even if still — keeps click-through in sync
    const moved = p.x !== lastCursor.x || p.y !== lastCursor.y;
    lastCursor = p;
    const b = win.getBounds();
    if (moved || (Date.now() % 200 < 40)) {
      win.webContents.send('cursor', { x: p.x - b.x, y: p.y - b.y });
    }
  }, 16);
}

// ---------------------------------------------------------------- tray
function buildTray() {
  const icon = nativeImage.createFromPath(path.join(ROOT, 'assets', 'tray.png'));
  tray = new Tray(icon);
  tray.setToolTip('Desktop Cat');
  const menu = Menu.buildFromTemplate([
    { label: 'Show cat', click: () => showCat() },
    { label: 'Hide cat', click: () => hideCat() },
    { label: 'Call cat to me', click: () => { showCat(); win && win.webContents.send('cmd', 'callCat'); } },
    { type: 'separator' },
    { label: 'Exit', click: () => quitApp() },
  ]);
  tray.setContextMenu(menu);
  tray.on('click', () => showCat());
}
function showCat() { if (win) { win.showInactive(); win.webContents.send('cmd', 'shown'); } }
function hideCat() { if (win) { win.webContents.send('cmd', 'hidden'); win.hide(); } }
function quitApp() {
  if (quitting && !win) { try { app.exit(0); } catch (_) {} try { process.exit(0); } catch (_) {} return; }
  quitting = true;
  clearInterval(cursorTimer); cursorTimer = null;
  try { flushStore(); } catch (_) {}
  try { if (tray) { tray.destroy(); tray = null; } } catch (_) {}
  try {
    if (win && !win.isDestroyed()) {
      try { win.setIgnoreMouseEvents(true); } catch (_) {}
      win.removeAllListeners();
      win.destroy();
    }
  } catch (_) {}
  win = null;
  try { app.exit(0); } catch (_) {}
  // Failsafe if Electron hangs after destroy (stuck overlay / can't Exit)
  setTimeout(() => { try { process.exit(0); } catch (_) {} }, 400);
}

// ---------------------------------------------------------------- IPC
function wireIpc() {
  ipcMain.handle('layout:get', () => {
    applyLayout();
    return computeLayout();
  });
  ipcMain.handle('store:load', () => store);
  ipcMain.on('store:prefs', (_e, prefs) => {
    const prevMulti = store.prefs.multiMonitor;
    store.prefs = { ...store.prefs, ...prefs };
    scheduleSave();
    if (win) {
      setTopLevel(store.prefs.alwaysOnTop);
      if (prevMulti !== store.prefs.multiMonitor) applyLayout();
    }
    if (app.isPackaged) {
      try { app.setLoginItemSettings({ openAtLogin: !!store.prefs.autoStart }); } catch (_) {}
    }
  });
  ipcMain.on('store:pet', (_e, pet) => { store.pet = pet; scheduleSave(); });
  ipcMain.on('win:ignore', (_e, ignore) => {
    if (win) win.setIgnoreMouseEvents(!!ignore, { forward: true });
  });
  // keyboard focus is only needed while the rename box is open
  ipcMain.on('win:focusable', (_e, on) => {
    if (!win) return;
    win.setFocusable(!!on);
    if (on) win.focus();
  });
  ipcMain.on('app:hide', hideCat);
  ipcMain.on('app:quit', () => quitApp());
  ipcMain.handle('app:info', () => ({ packaged: app.isPackaged, version: app.getVersion() }));
  ipcMain.on('notify:show', (_e, payload = {}) => {
    const now = Date.now();
    if (quitting) return;
    if (now - lastNotifyAt < 20000) return; // hard cooldown even if renderer misbehaves
    lastNotifyAt = now;
    showToast(payload.title, payload.body);
  });
  ipcMain.on('app:error', (_e, msg) => {
    showToast('Desktop Cat failed', String(msg || 'Something went wrong').slice(0, 180));
    try { if (tray) tray.displayBalloon({ title: 'Desktop Cat', content: String(msg || 'Startup error').slice(0, 180) }); } catch (_) {}
  });
}

// ---------------------------------------------------------------- lifecycle
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showCat());
  app.whenReady().then(() => {
    registerProtocol();
    store = loadStore();
    wireIpc();
    createWindow();
    buildTray();
    startCursorPolling();
    for (const ev of ['display-added', 'display-removed', 'display-metrics-changed']) {
      screen.on(ev, () => setTimeout(applyLayout, 250));
    }
  });
  app.on('before-quit', () => { quitting = true; clearInterval(cursorTimer); try { if (tray) tray.destroy(); } catch (_) {} flushStore(); });
  app.on('window-all-closed', () => { if (quitting || process.platform !== 'darwin') app.quit(); });
}
