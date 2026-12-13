# Pixel Cat – Windows desktop pet (Electron)

Your calico cat, extracted from your own artwork (nothing redrawn), living on your desktop.

## Run it (Windows 10/11)
1. Install Node.js 20+ from nodejs.org
2. In this folder:  `npm install`  then  `npm start`
3. Tray icon (bottom-right) → Show / Hide / Call cat to me / Exit.

## Build the .exe
`npm run dist:portable`  → `dist/PixelCat-1.0.0-portable.exe`
`npm run dist`           → portable + installer (NSIS)
(needs internet once, so electron-builder can download Electron.)

## Controls
- Hover cat: it captures the mouse; everywhere else clicks pass through to your apps.
- Click head / belly / paws / tail / body: different reactions. Double-click: random cute animation.
- Press and drag on the HEAD: petting (happy eyes, purr, hearts, affection up).
- Press and drag on the body: pick up; release to throw/drop; it falls, bounces, lands.
- Right-click: Pet, Play (ball), Feed (bowl), Sleep, Wake up, Pick up, Change name, Settings, Hide, Exit.
- Drag the ball with the mouse and throw it.

## Settings (saved to %APPDATA%/Pixel Cat/pixelcat.json)
Size, speed, random walking, always-on-top, sound, volume, start with Windows (works in the packaged exe), all monitors.
Mood (happiness / energy / sleepiness / affection) and name are saved too.

## Project layout
- src/main.js – transparent click-through overlay window, tray, storage, IPC
- src/preload.js – safe bridge
- src/renderer/cat.js – state machine (IDLE WALK RUN SIT SLEEP WAKE JUMP LAND PLAY GROOM STRETCH PETTED DRAGGED STARTLED)
- src/renderer/brain.js – autonomous behaviour (weighted random, anti-repeat, driven by personality)
- src/renderer/personality.js – the 4 stats + persistence
- src/renderer/draw.js, world.js, sprites.js, audio.js, ui.js, app.js, style.css, index.html
- assets/sprites/*.png – 16 extracted poses; assets/sounds/*.wav – synthesised sfx
- tools/extract.py, build_meta.py, make_sounds.py – regenerate assets
- tests/ – logic.test.js (npm test), smoke.py, interact.py, shots.py (Playwright, need a local http server)

## Modifying
- New artwork: replace the PNGs, edit tools/build_meta.py (facing, head circle, eyes, tail side), run it.
- Behaviour odds: Brain.weights() in brain.js. Stat rates: Personality.tick().
- New animation: add `enter_X/u_X` in cat.js, trigger from brain.start().
