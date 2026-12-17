# Desktop Cat — full flow summary

Desktop Cat is a transparent, always-on-top Electron overlay pet. One brain picks **one activity at a time**. Each activity is a **state** (or PLAY/IDLE act). Motion is mostly **pose switching + procedural squash/breathe/bob**, not frame-by-frame film animation.

---

## 1. App shell (screen / window)

| Piece | What it does |
|--------|----------------|
| **Overlay window** | Frameless, transparent, full desktop (or all monitors). Always on top. |
| **Click-through** | Mouse passes through everywhere except on the cat, ball, or open UI. |
| **Tray** | Show / Hide / Call cat / Exit. |
| **Persistence** | Mood + prefs saved under `%APPDATA%` (`pixelcat.json`). |
| **Custom scheme** | Loads as `pixelcat://` so assets/audio work reliably. |

**Screen geometry**

- Cat lives in the **desk band**: from `bandTop` down to **floor** (just above the Windows taskbar).
- Taskbar itself stays clickable (`inTaskbar` forces click-through on).
- Multi-monitor: optional; floors/edges per display.

---

## 2. Core loop

```
brain.decide → cat.go(STATE) → each frame u_STATE sets pose/motion
→ when done → brain.decide again (or pending menu action)
```

**Needs (0–100)** drive weights: **HAP / ENE / SLP / AFF / HUN**.

| Need | Rises when… | Falls when… |
|------|-------------|-------------|
| Happiness | Pet, play, feed | Neglect, startle, drop |
| Energy | Sleep, feed | Walk/run/play |
| Sleepiness | Awake time, low energy | Sleep |
| Affection | Petting | Time alone |
| Hunger | Time / moving | Feed |

**Mood labels:** hungry · sleepy · happy · grumpy · calm.

---

## 3. States (high level)

| State | Role |
|--------|------|
| `SIT` | Default rest; watch cursor or loaf |
| `IDLE` | Short expressions / stand / wave / box… |
| `WALK` / `RUN` | Move across desk |
| `JUMP` → `LAND` | Arc jump |
| `SLEEP` → `WAKE` | Sleep cycle |
| `STRETCH` | Stretch or yawn |
| `GROOM` | Lick / scratch ear / wash |
| `PLAY` | All play acts (ball, peek, yarn…) |
| `PETTED` | Being pet / happy hop |
| `DRAGGED` | Picked up → fall → land |
| `STARTLED` | Jump scare / shocked / angry |

---

## 4. Gestures (mouse)

| Gesture | Region | Result |
|---------|--------|--------|
| **Hover** | Near cat | Overlay captures mouse; cat may look / follow |
| **Click head** | Head | Happy pet burst |
| **Click belly** | Belly | Play (roll / wiggle / paws / hop) |
| **Click paws** | Paws | Paws / scratch / bat |
| **Click tail** | Tail | Turn around (`lookback`) |
| **Click body** | Body | Sit / meow / tilt / surprised (random) |
| **Double-click** | Anywhere on cat | Short purr → dash hops → play |
| **Drag head** (small) | Head | Continuous **pet** (purr, hearts) |
| **Drag body** (or long head drag) | Body | **Pick up** → held pose follows cursor |
| **Release** | — | Drop / fall / land |
| **Right-click** | Cat | Context menu |
| **Drag ball** | Ball | Throw; cat chases if energy allows |
| **Escape** | Carrying | Drop |

**Hit testing:** screen AABB aligned to drawn sprite (head `ax`), then pixel mask, then soft oval on the **body center** (not a floating invisible box beside the cat).

---

## 5. Menu actions

| Menu | Flow |
|------|------|
| **Pet** | `PETTED` menuPet (animated hand + purr) |
| **Play** | Spawn ball → `PLAY` ball chase |
| **Feed** | Spawn bowl → walk to bowl → eat → lick lips |
| **Sleep** | `SLEEP` |
| **Wake** | `WAKE` or perk-up stretch |
| **Pick up** | `DRAGGED` / carrying until click or Esc |
| **Rename / Settings / Hide / Exit** | UI / tray / quit |

---

## 6. Motion cookbook (how each idea moves)

Motion pattern key:

- **Cycle** = flip poses on a timer  
- **Bob** = `dy` / `sx`/`sy` sine  
- **Breathe** = gentle scale pulse  
- **Physics** = `z` jump / fall  

### Locomotion

| Idea | Pose sequence | Extra motion |
|------|----------------|--------------|
| **Walk** | `walk` ↔ `stand` | Vertical bob, tiny rot, foot SFX |
| **Run** | `run` → `leap` → `run` → `crouch` | Bigger bob, skid crouch on stop |
| **Follow cursor** | Walk toward cursor | Same walk cycle; stops near pointer |
| **Bottom chase** | Walk/run along floor strip | Only if not already over cat |
| **Jump** | crouch → `leap` air → crouch land | Gravity on `z`, squash on land |
| **Zoomies** | Run cycle to 4 random spots | Fast run poses |
| **Turn** | Squash `sx` → flip dir → expand | Short pause mid-turn |

### Rest / idle

| Idea | Pose | Motion |
|------|------|--------|
| **Sit** | `sit` (+ look/tilt/paw if watching) | Breathe; eyes track cursor |
| **Lie** | `loaf` | Slow breathe |
| **Stand / look around** | `stand` | Face flip, occasional `?` |
| **Tilt** | `tilt` | Head sway + `?` |
| **Meow** | `yawn` mouth flash on `sit` | Scale pulse + text bubble |
| **Tailflick** | `sit` | Strong procedural tail |
| **Watch** | sit/look/tilt/paw | Cursor-driven |
| **Wink / shy / blush / hearts / sleepy / happy** | Matching cute PNGs | Breathe + FX hearts/notes |
| **Wave** | `wave` | Bob + hearts/notes |
| **Box** | `box` | Breathe in cardboard |
| **Butterfly** | `butterfly` | Head bob + stars |
| **Back** | `back` | Slight sway (sulk / ignore) |

### Sleep

| Phase | Poses | Motion |
|-------|-------|--------|
| Settle | sit → loaf | Soft squash |
| Sleep | `sleep` | Deep breathe + `z` bubbles |
| Wake | loaf → `yawn` | Stretch scale |
| After wake | Often `stretch` | Long-body stretch wiggle |

### Groom

| Act | Poses | Motion |
|-----|-------|--------|
| Lick | `lick` ↔ `sit` | Tiny head bob |
| Ears | `scratch` ↔ `sit` | Fast rot jitter |
| Wash | lick / sit / scratch loop | Mix of above |

### Play

| Act | Poses / phases | Motion |
|-----|----------------|--------|
| **Paws** | `paw` ↔ `sit` | Paw rot wiggle |
| **Tail chase** | `sit` | Spin in place (face flips), strong tail |
| **Roll** | `roll` mid, sit edges | Wiggle rot + hearts |
| **Bat** | `paw` at cursor | Watch + bat |
| **Hop** | crouch → leap → land ×3 | Small jumps |
| **Pounce** | crouch wiggle → leap → land | Forward vault |
| **Stalk** | crouch sneak → wiggle → leap | Slow walk then attack |
| **Wiggle** | `stretch` / `reach` / `sit` | Side shake + stars |
| **Scratch play** | `scratch` / `crouch` | Dig rot + dust |
| **Yarn** | `yarn` | Side sway + stars |
| **Reach** | `reach` | Up-bob + hearts |
| **Peek** | walk to **desk edge** → tuck → `peek` | Same side above taskbar; face inward; bob in from bezel |
| **Ball** | walk/run chase → crouch → leap swat | Ball physics; multiple hits |
| **Eat** | walk to bowl → crouch munch → lick | Food drains; then bowl gone |

### Pet / carry / startle

| Act | Pose | Motion |
|-----|------|--------|
| Pet drag | `happy` | Sway with mouse, purr, hearts |
| Happy click | `happy` | Hop |
| Menu pet | `happy` + hand overlay | Hand circles head |
| **Pick up** | `held` | Follows cursor tightly; tilt with velocity; heart rain |
| Drop | `leap` fall → `LAND` crouch | Bounce optional → annoyed/sit/happy |
| Startled | leap/crouch puff | Back hop |
| Surprised | `shocked` | Pop squash + shake |
| Annoyed | `angry` | Tail thrash, turn away |

---

## 7. Pose inventory (32)

### Original / core
`sit` `stand` `walk` `run` `leap` `crouch` `loaf` `sleep` `stretch` `yawn` `lick` `scratch` `roll` `held` `paw` `tilt` `look`

### Cute faces
`happy` `wink` `shy` `blush` `hearts` `sleepy`

### New sheet extras
| Pose | Used for |
|------|----------|
| `angry` | Startled annoyed |
| `shocked` | Startled surprised |
| `wave` | Idle greet / attention |
| `reach` | Play reach + wiggle mix |
| `box` | Idle in box |
| `butterfly` | Idle curiosity |
| `back` | Idle sulk |
| `peek` | Edge peek play |
| `yarn` | Yarn play |

---

## 8. Eating flow (detail)

1. Menu **Feed** (or future auto) → `toys.spawnBowl` near cat.  
2. `PLAY` act `eat`, phase `go`: walk/run to bowl.  
3. Phase `eat`: `crouch`, munch bob, `munch` SFX, hearts; `bowl.food` drains.  
4. On empty: `onFeed()` (HUN down, ENE/HAP up).  
5. Phase `lickLips`: `lick` ↔ `sit`, then bowl removed.

---

## 9. Peek flow (detail)

1. Brain picks `peek` (more if cursor near / affection up).  
2. Choose **left or right** desk edge (usually the *other* side).  
3. `y` = **floor** (strip above taskbar only).  
4. Walk there → short **hide** tuck toward bezel → **peek** pose facing inward.  
5. Bob slightly into the desktop, then done.

---

## 10. Notifications & speech

- **Windows toasts:** hungry / sleepy / miss you / play / sleep / wake (respect on/off + rare/normal/often).  
- **Speech bubbles:** short lines over the cat (`I'm hungry!`, etc.), separate cooldown from toasts.

---

## 11. Settings that change feel

| Setting | Effect |
|---------|--------|
| Size | Sprite scale |
| Speed | Walk/run rate |
| Wander | Enables roam walk/run/follow weights |
| Sound / volume | SFX + purr |
| Always on top | Overlay z-order |
| Multi-monitor | Span all displays |
| Notifications | Toasts on/off + frequency |
| Start with Windows | Login item (packaged) |

---

## 12. Brain decision sketch

```mermaid
flowchart TD
  done[Activity done] --> decide{brain.decide}
  decide -->|low ENE / high SLP| sleep[SLEEP]
  decide -->|ball moving| ball[PLAY ball]
  decide -->|near moving cursor| follow[WALK follow]
  decide -->|weights| pick[Weighted random act]
  pick --> sit[SIT / IDLE faces]
  pick --> move[WALK / RUN / JUMP]
  pick --> play[PLAY acts]
  pick --> care[GROOM / STRETCH / YAWN]
  pick --> peek[PLAY peek to edge]
```

Recent acts are penalised so the cat doesn’t spam one behaviour.

---

## 13. File map

| File | Responsibility |
|------|----------------|
| `src/main.js` | Window, tray, click-through IPC, quit, store, toasts |
| `src/preload.js` | Safe bridge |
| `src/renderer/app.js` | Input, menu, loop, carry/pet gestures |
| `src/renderer/cat.js` | All states + motion |
| `src/renderer/brain.js` | What to do next |
| `src/renderer/personality.js` | Needs |
| `src/renderer/world.js` | Floor, taskbar, toys |
| `src/renderer/sprites.js` / `draw.js` | Load poses, draw, eyes, FX |
| `src/renderer/notify.js` | Toast + bubble copy |
| `assets/sprites/*.png` | Pose art |
| `assets/poses_extra_sheet.jpg` | Source sheet for new poses |

---

## 14. How to try each highlight

| Want to see… | Do this |
|--------------|---------|
| Pet | Drag on **head** |
| Pick up | Drag on **body** (or menu Pick up) |
| Ball | Menu **Play**, drag the ball |
| Eat | Menu **Feed** |
| Peek | Wait near cat (auto) — walks to side above taskbar |
| Wave | Idle near cursor / attention |
| Angry / shocked | Startle while sleeping, or drop roughly |
| Double-click dash | Double-click the cat |

---

*Generated from the current `pixelcat/` code on the development branch.*
