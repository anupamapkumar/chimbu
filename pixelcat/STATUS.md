# Status and hand-off

## Done and tested (headless Chromium, not Electron)
- 16 poses extracted from the sheet + hero sprite; owner's hand/hearts removed from the petting pose (that pose is not used).
- 14-state machine, all listed animations, personality, brain, menu (10 items, all wired), settings, rename, toys, food, sounds.
- 16 Node logic tests pass. 10-minute simulated soak: no errors. ~50 real-mouse interaction checks passed.
- Bugs found and fixed by testing: startup crash, stuck PETTED state, tail-vs-paws click region, intro-meow hijack.

## NOT done / NOT verified – be aware
1. **No .exe.** The workspace has no network for npm, so Electron and electron-builder were never installed. Build it on your PC (see README).
2. **The Electron shell has never been launched in real Electron.** main.js is only tested against a stub (tests/main.mock.test.js: window flags, multi-monitor span, IPC, saving, path-traversal guard). Real click-through, tray and autostart behaviour are unverified. Expect small fixes on first run.
3. Visual checks done: run cycle no longer ghosts, tail wag has no seams, petting hand sits above the head. Faint ring remains around the happy/closed eye patches (fur-colour cover) - cosmetic; tune in draw.js drawEyes().
4. "Additional animation frames" are procedural (squash, sway, crossfade) on the 16 poses; no new hand-drawn frames exist.
5. Sounds are synthesised (meow quality is basic); you may want to swap in real recordings in assets/sounds.
6. Possible tuning: sprite scale (BASE_SCALE in cat.js), walking-cycle feel, head hit-circles in build_meta.py.

## Next steps (in order)
1. npm install && npm start on Windows; check transparency, click-through, tray.
2. Fix anything in main.js (window flags, setIgnoreMouseEvents forwarding, always-on-top level).
3. Verify items 3 above; tune.
4. npm run dist:portable to get the .exe.

## Latest test results (headless Chromium)
16/16 logic tests, smoke test of every state, 10-minute soak, and the full interaction suite all pass with zero JS errors.
Fixed this session: null previous-frame crash on first pose change, ghosting during gait, eye-patch colour, stale-pixel edge line.
One earlier flaky check (double-click -> random cute animation) did not fail in the final run.

Update: double-click handling fixed (2nd press counts even if the pose changed); interaction suite passed 6/6 repeated runs; `npm test` runs logic + main mock tests. npm registry is unreachable from this workspace, so no .exe could be built here.
