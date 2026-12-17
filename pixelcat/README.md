# Desktop Cat — Windows desktop pet (Electron)

A calico cat from your own artwork, living on the Windows desktop. The app name is **Desktop Cat**. The cat’s personal name defaults to Desktop Cat and can be changed in the menu.

## Run (Windows 10/11)

1. Install Node.js 20+ from nodejs.org (add it to PATH).
2. In this folder:

```
npm install
npm start
```

If `npm` is not on PATH, use the full path, for example:

```
"C:\Program Files\nodejs\npm.cmd" start
```

You can also launch:

```
node_modules\electron\dist\electron.exe .
```

Tray icon (bottom-right) → Show / Hide / Call cat to me / Exit.

Quit from the tray **Exit** or the right-click menu **Exit application** so the process actually ends.

## Build the Windows EXE

```
npm run dist:portable
```

Creates `dist/DesktopCat-Portable-1.1.0.exe`.

```
npm run dist
```

Creates the portable EXE plus an NSIS installer `DesktopCat-Setup-1.1.0.exe`.

Needs internet once so electron-builder can download Electron.

## Controls

- Hover the cat: it captures the mouse. Everywhere else, clicks pass through to your apps.
- Click head / belly / paws / tail / body: different reactions.
- Double-click: purr, then a short play dash (cooldown so it does not stack).
- Drag the head: pet (purr, hearts, affection up).
- Drag the body: pick up; release to drop.
- Right-click menu: Pet, Play, Feed, Sleep, Wake up, Pick up, Change name, Settings, Hide cat, Exit application.
- **Play** always spawns a ball. Drag the ball; the cat notices and chases it.
- Status bars: HAP (happiness), ENE (energy), SLP (sleepiness), AFF (affection), HUN (hunger). Saved between sessions.

## Settings (saved under %APPDATA%)

Size, speed, volume, sound, wander on my own, always on top, Windows notifications on/off, alert frequency (rare / normal / often), start with Windows (packaged EXE), all monitors.

## Project layout

- `src/main.js` — overlay window, tray, storage, native Windows notifications, IPC
- `src/preload.js` — bridge
- `src/renderer/cat.js` — animation states
- `src/renderer/brain.js` — one activity at a time, driven by needs
- `src/renderer/personality.js` — HAP / ENE / SLP / AFF / HUN
- `src/renderer/notify.js` — toast + speech-bubble copy (separate from animation)
- `src/renderer/app.js`, `world.js`, `draw.js`, `ui.js`, `audio.js`
- `assets/sprites/*.png` — poses from your sheet (same cat, not redrawn)
- `assets/sounds/*.wav`
- `tests/` — `npm test`

## Animation cleanup (from the attached video)

Removed or reduced:

- Two poses drawn on top of each other (ghost sit + stand/look).
- Rapid sit/stand strobe while chasing the tail.
- Watch-cursor flipping wink/blush/shy every few seconds.
- Constant cursor chasing along the bottom strip.
- Play menu random-gesture instead of a real ball.

Kept: sit, walk, run, play, yawn, sleep, wake, pet, groom, stretch, ball chase.

## Tests

```
npm test
```
