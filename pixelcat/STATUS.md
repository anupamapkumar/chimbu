# Desktop Cat — status

Renamed from Pixel Cat / Chimbu to **Desktop Cat**. Same project folder (`pixelcat/`) so paths stay valid.

## This upgrade
- User-facing name, tray, window title, toasts, installer product name: Desktop Cat.
- Hunger (HUN) plus HAP / ENE / SLP / AFF, all persisted.
- Play always spawns a draggable ball the cat chases.
- Native Windows notifications with on/off + frequency; speech bubbles with cooldown.
- Animation cleanup from the error video (no dual-pose flash, less pose thrash).
- Exit destroys tray + window and `app.exit(0)`.
- Overlay keeps running when the window is not focused.

## Tests
`npm test` — 18 logic tests + main mock.

## Run
See README.md. Use tray **Exit** to close fully if an old Pixel Cat shortcut is still running.
