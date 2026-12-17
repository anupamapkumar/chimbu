'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('petAPI', {
  loadStore: () => ipcRenderer.invoke('store:load'),
  savePrefs: (p) => ipcRenderer.send('store:prefs', p),
  savePet: (p) => ipcRenderer.send('store:pet', p),
  setIgnore: (v) => ipcRenderer.send('win:ignore', v),
  setFocusable: (v) => ipcRenderer.send('win:focusable', v),
  hide: () => ipcRenderer.send('app:hide'),
  quit: () => ipcRenderer.send('app:quit'),
  info: () => ipcRenderer.invoke('app:info'),
  notify: (p) => ipcRenderer.send('notify:show', p),
  reportError: (msg) => ipcRenderer.send('app:error', msg),
  getLayout: () => ipcRenderer.invoke('layout:get'),
  onCursor: (cb) => ipcRenderer.on('cursor', (_e, p) => cb(p)),
  onLayout: (cb) => ipcRenderer.on('layout', (_e, l) => cb(l)),
  onCommand: (cb) => ipcRenderer.on('cmd', (_e, c) => cb(c)),
});
