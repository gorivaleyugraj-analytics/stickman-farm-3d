# Stickman Farm 3D

A mobile-first 3D farming game built with [Three.js](https://threejs.org/),
vanilla JavaScript ES modules and Vite.

> **Status: Phase 7 — final QA, performance and release preparation.**
> All gameplay, save/load, autosave, recovery, day/night, farm expansion and
> mobile-first controls are complete. The project is stable and tested:
> 167 tests across 15 files, passing.

## Requirements

- Node.js 22 or newer
- npm 10 or newer
- A browser with WebGL 2 and native ES modules

## Browser compatibility

- The production build targets ES2020 (`vite.config.js`).
- Rendering requires WebGL 2 through Three.js.
- Input uses Pointer Events, including pointer capture for the joystick and
  camera gestures.
- Progress is stored with `localStorage`.
- The responsive shell uses CSS safe-area insets, `svh`/`dvh` viewport units and
  `ResizeObserver`.
- Android Chrome has been manually verified on a Motorola Edge 50 Fusion
  (Android 16, Adreno 710). Other browsers and devices have not been verified.

## Device verification

Stage 3E manual verification was completed on:

- Motorola Edge 50 Fusion
- Android 16
- Chrome
- Adreno 710

The following were confirmed on the device: cold startup and rendering,
loading-overlay dismissal, gameplay and touch controls, the full crop cycle,
shop and unlock flows, save/load (reset behavior not separately verified), portrait and landscape layout,
address-bar resizing, 5–10 minutes of continuous play, and background/foreground
switching. No startup error, blank screen, frozen controls, duplicate state or
crash was reported.

This is a single-device manual check. It does not cover other Android devices,
other browsers, or automated GPU or memory profiling.

## Setup

```sh
cd stickman-farm-3d
npm install
npm run dev
```

Vite prints a local URL (usually `http://localhost:5173`). The dev server also
listens on the local network so an Android phone on the same Wi-Fi network can
open the same URL.

### Viewing on Android

1. Start the server with `npm run dev`.
2. Find the **Network** URL printed by Vite, for example
   `http://192.168.1.42:5173/`.
3. Open that URL in Chrome on the Android phone.
4. Use the joystick in the lower-left corner to walk; drag anywhere else to
   orbit the camera and pinch to zoom.
5. Stand next to a plot and tap the round action button in the lower-right
   corner to plough, plant, water or harvest.
6. Stand next to a locked plot and tap the action button to open the unlock
   dialog, then confirm the coin price.
7. Tap the **Shop** button on the right rail to buy seeds or sell wheat, and the
   **Bag** button to review seeds, produce and coins. The HUD clock shows the
   current day, time and period.
8. The HUD save chip shows **Saved**, **Saving…** or **Save failed**. Open the
   **Bag** and use **Save now** for an immediate manual save, or **New game** to
   reset progress after a confirmation.
9. Reopen the page to continue from the saved player position, camera, plots,
   crops, coins, inventory and in-game time. If a save cannot be read, a recovery
   dialog offers a confirmed new game instead of silently overwriting it.
10. If the phone cannot connect, allow port `5173` through the development
    machine firewall and confirm both devices are on the same network.

## Controls

| Input | Action |
| --- | --- |
| Joystick, lower-left (touch) | Walk in any direction, relative to the camera |
| `W` `A` `S` `D` / arrow keys | Walk forward, left, backward and right |
| Release movement input | Decelerate smoothly to a stop |
| One-finger drag / mouse drag | Orbit the camera around the stickman |
| Pinch | Zoom in and out |
| Mouse wheel | Zoom in and out |
| `E` / `Space` | Plough, plant, water or harvest the highlighted plot, or unlock a locked one |
| Round action button (touch) | Same contextual farm or unlock action |
| `B` | Open or close the farm shop |
| `I` | Open or close the inventory |
| Bag → **Save now** | Save immediately |
| Bag → **New game** | Delete the save and reset progress after confirmation |
| `Esc` | Close the open panel |
| Shop / Bag rail buttons (touch) | Same as `B` / `I` |

Movement is normalised, so diagonal input does not move faster than straight
movement. The character accelerates, decelerates, turns toward the direction of
travel and stays inside the fence; the barn is a solid obstacle. Joystick
touches are captured by the joystick element, so they never start a camera drag,
and a second finger can orbit or pinch while the joystick is held.

The farm action is edge-triggered: holding `E` or `Space` performs a single
action, and the action button queues one action per tap. The nearest plot within
2.15 metres is highlighted and the prompt above the controls shows what the
action will do. Locked plots are highlighted too: the prompt shows the plot
label, its coin price and your current balance, and the action opens a
confirmation dialog instead of farming.

Opening the shop, inventory or unlock dialog pauses movement and farm actions
until the panel is closed, so a stray tap cannot walk the stickman or harvest a
plot behind the overlay. The joystick and action button stay clear of the
panels and are fully usable again as soon as they close.

The camera follows the stickman with smooth damping. It keeps the same orbit
controls, pitch limits and zoom range (12–34 metres) as Phase 1, and starts at
20 metres on portrait screens or 16.5 metres on landscape screens.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server with hot reload. |
| `npm run build` | Create an optimized production build in `dist/`. |
| `npm run preview` | Serve the production build locally for testing. |
| `npm run test` | Run the Vitest suite once. |

## Project structure

```text
stickman-farm-3d/
├── index.html                 # Mobile-first shell, HUD, joystick and boot overlay
├── vite.config.js             # Vite configuration (LAN access, ES2020 output)
├── package.json               # Scripts and dependencies
├── src/
│   ├── main.js                # Wires the boot controller to the scene and boot overlay
│   ├── style.css              # Responsive shell, joystick, safe areas and boot states
│   ├── core/
│   │   ├── boot.js            # Watchdog, single import retry, error panel and ready transition
│   │   ├── Game.js            # Renderer, scene, day/night, farm/world/UI composition, loop
│   │   ├── GameClock.js       # Clamped, frame-rate-independent game time
│   │   ├── constants.js       # Shared scene constants
│   │   ├── math.js            # clamp, smoothstep and pixel-ratio helpers
│   │   ├── random.js          # Deterministic procedural placement
│   │   ├── renderer.js        # WebGL renderer with conservative retry on context failure
│   │   └── startupError.js    # Accurate boot-overlay error formatting
│   ├── farming/
│   │   ├── FarmSystem.js      # Authoritative plot state, actions and farm events
│   │   ├── CropGrowthSystem.js# Pure progress, stage and moisture growth rules
│   │   ├── PlotExpansionSystem.js # Coin quotes, purchase validation and unlock transaction
│   │   ├── expansionConfig.js # Configurable starting plot count and rising price curve
│   │   ├── PlotInteractionSystem.js # Nearest-plot targeting and obstacle checks
│   │   └── wheat.js           # Configurable wheat timings, stages and water needs
│   ├── daynight/
│   │   ├── DayNightSystem.js  # Deterministic clock, periods, lighting and celestial positions
│   │   └── dayNightConfig.js  # Day length, start time, periods and lighting keyframes
│   ├── economy/
│   │   ├── items.js           # Item catalogue (ids, names, icons, kinds)
│   │   ├── prices.js          # Starting coins and buy/sell prices
│   │   ├── InventorySystem.js # Validated, atomic seed and produce quantities
│   │   ├── EconomySystem.js   # Authoritative whole-coin balance
│   │   ├── ShopSystem.js      # Quotes, purchases, sales and stock checks
│   │   └── inventoryView.js   # Pure HUD/panel display state
│   ├── save/
│   │   ├── SaveSystem.js      # localStorage access, debounce, autosave and status
│   │   ├── saveSchema.js      # Versioned schema, migration, validation and serialization
│   │   └── gameState.js       # Capture, apply and reset adapters for live systems
│   ├── camera/
│   │   ├── FarmCamera.js      # Smoothed follow-orbit camera and gestures
│   │   └── cameraMath.js      # Zoom/pitch limits and responsive framing
│   ├── entities/
│   │   ├── Stickman.js        # Procedural stickman model and animated rig
│   │   ├── StickmanAnimator.js# Idle and walk pose blending
│   │   ├── CharacterController.js # Kinematic movement, collision and ground alignment
│   │   ├── characterConfig.js # Speed, spawn, play bounds and obstacles
│   │   ├── groundHeight.js    # Terrain and raised plot-bed height lookup
│   │   └── movement.js        # moveTowards and shortest-arc angle damping
│   ├── input/
│   │   ├── InputManager.js    # Combines keyboard, joystick and action input
│   │   ├── KeyboardInput.js   # WASD/arrow keys plus edge-triggered E/Space
│   │   ├── ActionButton.js    # Context-sensitive touch action button
│   │   ├── TouchControls.js   # Pointer-captured joystick with multi-touch safety
│   │   └── joystickMath.js    # Dead zone, clamping and direction mapping
│   ├── ui/
│   │   ├── ActionPrompt.js    # Contextual prompt and toast messages
│   │   ├── ModalPanel.js      # Shared panel open/close and focus handling
│   │   ├── InventoryPanel.js  # Inventory panel plus HUD seed/coin chips and save controls
│   │   ├── ShopPanel.js       # Buy/sell tabs, quantity stepper and totals
│   │   ├── UnlockPanel.js     # Plot price confirmation dialog
│   │   ├── ConfirmPanel.js    # Reusable destructive-action confirmation dialog
│   │   ├── SaveIndicator.js   # Compact HUD save-state chip
│   │   └── TimeDisplay.js     # Minute-throttled HUD day, clock and period
│   └── world/
│       ├── World.js           # Assembles the farm scene and applies day/night state
│       ├── layout.js          # 4×4 plot metadata and farm layout constants
│       ├── Terrain.js         # Ground, low-poly hills and dirt paths
│       ├── paths.js           # Shared path rectangles and surface heights
│       ├── Plots.js           # State-driven soil, furrows, highlight and crops
│       ├── CropView.js        # Shared-geometry wheat seed/sprout/growing/mature views
│       ├── PlotEffects.js     # Pooled plough, plant, water, harvest and unlock particles
│       ├── Barn.js            # Procedural barn, roof, door, windows and hay
│       ├── Fence.js           # Instanced perimeter fence and entrance
│       ├── Trees.js           # Instanced low-poly trees and tree shadows
│       ├── Props.js           # Instanced rocks and grass tufts
│       ├── Sky.js             # Gradient dome, sun, moon, stars, fireflies and clouds
│       ├── LightingRig.js     # Hemisphere, sun and moon lights driven by the clock
│       ├── materials.js       # Shared palette and cached materials
│       ├── primitives.js      # Reused geometries and InstancedMesh helper
│       └── terrainHeight.js   # Shared height function for edge props
└── tests/
    ├── smoke.test.js          # Module and pure-helper smoke tests
    ├── boot.test.js           # Watchdog, import retry, startup failures and error dedupe
    ├── world.test.js          # Plot layout, camera limits and terrain tests
    ├── plots.test.js          # Plot tile resource ownership and shared-material safety
    ├── camera.test.js         # Orbit pointer tracking, capture loss and disposal
    ├── character.test.js      # Movement, collision, ground height and joystick tests
    ├── farming.test.js        # Clock, growth, plot actions, moisture and targeting tests
    ├── economy.test.js        # Inventory, coins, shop trades and harvest integration
    ├── expansion.test.js      # Prices, unlock transactions and unlocked-plot farming
    ├── dayNight.test.js       # Time progression, periods, rollover and lighting blends
    ├── save.test.js           # Serialization, validation, restoration, storage and autosave
    ├── input.test.js          # Edge-triggered E/Space farm actions
    ├── stickman.test.js       # Model rig, proportions and animation tests
    ├── touchTargets.test.js   # Mobile tap target sizing for modal and shop controls
    └── renderer.test.js       # WebGL context fallback, error detection and startup formatting
```

## Current world

- A flat playable farm clearing surrounded by gently rolling low-poly hills.
- A 4×4 grid of bordered plots. The inner 2×2 plots are unlocked and start as
  grass; the outer 12 are dry, weedy and carry a small wooden lock sign until
  bought with coins.
- Dirt lanes between plot rows and columns, a perimeter path, an entrance path
  and a barn path.
- A procedural red wooden barn with a gabled roof, framed double door, windows,
  loft opening, stone foundation and hay bales.
- A wooden perimeter fence with an open entrance on the south side.
- Procedurally placed low-poly trees, rocks, grass tufts, a gradient sky dome,
  clouds, a sun and moon that cross the sky, and stars that fade in at night.
- Warm morning and sunset light, a bright blue day and a deep blue night with
  gentle moonlight, glowing barn windows and pooled fireflies.
- Soft fake contact shadows under trees, the barn and the stickman instead of
  expensive real-time shadow maps.

## Stickman

The character is built entirely from Three.js primitives: a spherical head with
eyes and a smile, a torso, a neck, upper and lower arm segments with sphere
hands, and upper and lower leg segments with box feet. Arms and legs hang from
pivot groups, with elbow and knee joints, so the animator can swing them
independently. The rig is about 1.9 metres tall and uses a shared set of cached
geometries and six flat-shaded materials.

Movement uses a pure kinematic controller rather than a physics engine:

- Camera-relative input with normalised diagonal speed.
- Smooth acceleration (26 m/s²) and deceleration (32 m/s²).
- Shortest-arc turning toward the velocity direction.
- Axis-separated collision so the character can slide along obstacles.
- Playable bounds inset from the fence, plus a solid barn footprint.
- Ground alignment to the terrain, dirt paths and raised inner plot beds.

The animator blends a subtle idle sway into an alternating arm/leg walk cycle.
The leg swing speed follows the current movement speed, and the body bobs while
walking. No objects are allocated during the animation loop.

## Farming

The four inner plots start unlocked. The outer ring is locked, and every farming
action on a locked plot is rejected until the plot is bought (see
[Plot expansion](#plot-expansion)).

The lifecycle is:

```text
Grass -> Ploughed soil -> Planted -> Growing -> Ready to harvest
```

- **Plough** turns unlocked grass into darker soil with three clear furrows.
- **Plant** uses one wheat seed, places seeds in the soil and starts growth.
- **Water** fills the soil moisture, darkens the soil and plays a droplet burst.
- **Growth** uses accumulated game time, not frame count. Soil drains while a
  crop grows; below 55% moisture growth slows to half speed and at 16% or less
  it pauses until the plot is watered again.
- **Harvest** is only available on mature wheat. It removes the crop, returns
  the plot to prepared soil and adds one harvested wheat plus one seed to the
  inventory.

Wheat is defined in `src/farming/wheat.js`: 60 seconds of growth, four visual
stages, a scale per stage, moisture amount, action/slow/dry thresholds, drain
rate, starting seeds and harvest yields. `FarmSystem` owns the only plot state.
`Plots` and `CropView` derive all soil, furrow and crop visuals from it, and
only update when the state, stage or moisture bucket changes.

`PlotInteractionSystem` picks the nearest plot within 2.15 metres and rejects
plots hidden behind the barn. The target is highlighted in 3D, and the DOM
prompt plus the action button show the current action or explain why none is
available.

## Inventory, shop and coins

The economy starts with 100 coins and 6 wheat seeds. Prices live in
`src/economy/prices.js` and item metadata in `src/economy/items.js`, so new
items can be added without changing the inventory or shop logic.

- **Inventory** (`InventorySystem`) is the only owner of seed and produce
  quantities. It validates item ids and whole-number quantities, never allows a
  negative balance and applies multi-item changes atomically.
- **Coins** (`EconomySystem`) are whole numbers. Spending is rejected when the
  balance is too low, and the balance can never go negative.
- **Shop** (`ShopSystem`) quotes a total before a trade, checks both the coin
  balance and the available stock, then updates coins and inventory together.
  A failed step is rolled back, so a transaction can never half-apply.
- **Buying** wheat seeds costs 10 coins each. **Selling** harvested wheat pays
  8 coins each. Both use a quantity stepper with a live total, and the confirm
  button is disabled when the trade is not possible.
- **HUD** chips show the seed count and coin balance at all times. The inventory
  panel repeats seeds, harvested wheat and coins in a responsive list.

`FarmSystem` receives the shared inventory from the game, so planting and
harvesting use exactly the same seed count the shop and HUD display. Harvesting
keeps the Phase 3 seed reward while adding the new produce item.

## Plot expansion

Each of the twelve locked plots is bought individually; the inner 2×2 always
start unlocked.

- Prices live in `src/farming/expansionConfig.js`. The first expansion costs 50
  coins, each later one costs 25 more and the price is capped at 400 coins, so
  the twelve plots cost 50, 75, 100 … 325. Change `initialPrice`, `priceStep`,
  `maxPrice` or `initialUnlockedPlots` to retune the curve.
- `PlotExpansionSystem` owns the pricing and purchase rules and depends on the
  existing `EconomySystem` for coins. `FarmSystem.unlockPlot` remains the single
  owner of the authoritative plot state, so there is no duplicate unlock flag.
- A purchase quotes the plot, checks the balance, spends the coins and unlocks
  the plot as one transaction. If the unlock is rejected the coins are refunded.
  An already unlocked or missing plot is rejected without charging anything.
- Near a locked plot the prompt and action button show the plot label, its price
  and your balance. The action opens `UnlockPanel`, which repeats the plot,
  price and balance and offers **Unlock** or **Cancel**. When the balance is too
  low the confirm button is disabled and the dialog explains the shortfall.
- Success removes that plot's lock sign, weeds and dry base immediately, adds a
  grass tile and plays a small coin-coloured particle burst. The plot then
  supports the full plough → plant → water → grow → harvest lifecycle.

## Day/night cycle

`DayNightSystem` is a deterministic clock and lighting model with no Three.js
dependency. Its configuration is in `src/daynight/dayNightConfig.js`.

- A full day lasts eight real minutes by default (20 real seconds per in-game
  hour) and starts on day 1 at 08:00. `dayLengthSeconds`, `startHour` and
  `startDay` are configurable.
- Periods are Morning (05:00–09:00), Day (09:00–17:00), Evening (17:00–21:00)
  and Night (21:00–05:00). The HUD shows `Day N · HH:MM` plus the period.
- Lighting keyframes are interpolated smoothly across sky top and horizon
  colours, fog, ambient sky/ground colours and intensity, sun colour and
  intensity, moon intensity, star opacity, firefly density, window glow and
  cloud tint. There are no abrupt colour or light changes.
- The sun and moon positions are derived from the same hour, so they cross the
  sky continuously. Night keeps the farm readable with cool ambient and moon
  light, glowing barn windows, 160 stars and a small pool of 26 fireflies.
- `World.applyDayNight` applies the cached state to `Sky`, `LightingRig`, scene
  fog, scene background and the shared window material. The sky dome's vertex
  colours are only rewritten after the hour has moved slightly, and the HUD
  clock only touches the DOM when the displayed minute or day changes.
- The day/night clock and crop growth share the same clamped game delta, so crop
  progress and soil moisture continue across sunset, midnight and day rollover;
  a new day never resets a plot.

## Saving and loading

Saves use browser `localStorage` under the key `stickman-farm-3d:save`. There is
no backend, account or cloud dependency. The schema is versioned
(`SAVE_VERSION = 1`) and contains only plain JSON data:

```text
version, savedAt
player:    x, z, heading, camera { yaw, pitch, distance, userAdjustedZoom }
farm:      plots[16] { id, unlocked, state, moisture, crop, stageIndex,
                       growthProgress, dryNotified }
inventory: item id -> whole quantity
economy:   { coins }
worldTime: { day, hour }
settings:  forward-compatible plain object
```

`src/save/saveSchema.js` owns the pure schema, serialization, migration and
strict validation. It rejects corrupted JSON, unsupported future versions,
unknown or duplicate plot ids, missing plots, unknown items, negative or
fractional quantities, impossible crop/state combinations and out-of-range
moisture or time. `src/save/gameState.js` captures and applies state through the
existing authoritative systems, and `src/save/SaveSystem.js` is the only module
that touches `localStorage`.

- **Autosave** is debounced after successful plough, plant, water and harvest
  actions, shop purchases and sales, and plot unlocks. A 30-second periodic save
  also captures player movement. Progress is written immediately when the page
  becomes hidden, on `pagehide` and on `beforeunload` where supported.
- **Loading** happens once at startup, after the world and systems are created.
  Valid data is validated and applied to the existing systems, then plot visuals
  are refreshed in place. No extra plots, crops, event listeners or UI elements
  are created. A new game starts only when no valid save exists.
- **Recovery** keeps autosave paused when a save is corrupt, invalid or from a
  newer version, so the unreadable data is not silently overwritten. The HUD
  shows **Save failed** and a confirmation dialog offers a safe new game or lets
  the player keep playing. A manual save can overwrite the old data only after an
  explicit confirmation.
- **Reset** is available from **Bag → New game**. It asks for confirmation,
  warns that progress will be lost, removes only the game's save key, restores
  the configured coins, seeds, plots, player spawn, camera and time, and refreshes
  the existing world instead of rebuilding duplicate systems.
- The HUD save chip shows **Not saved**, **Saving…**, **Saved**, **Save failed**
  or **Save unavailable**. The Bag repeats the state and provides **Save now**.
- Save data is compact and excludes Three.js objects, particles and temporary
  toast messages.

## Startup resilience

The boot overlay is owned by `src/core/boot.js`. It starts a single 20-second
watchdog before the dynamic engine import and clears it on the first rendered
frame. If the engine import fails, it is retried once; the retry never starts
after the watchdog has already failed startup. Only the import is retried:
`Game` construction, `Game.start` and first-frame failures go straight to the
error panel. If both imports fail, the panel keeps the original error alongside
the retry error. The panel also keeps the existing error name, message, stack
and WebGL retry details, and adds reload guidance. Once the game is ready, a
late watchdog can never replace the running game, and repeated failures do not
create a second overlay.

## Mobile performance

- Player-facing screen resolution is capped at a device pixel ratio of `1.5`.
- Three.js and the game modules load as a separate chunk after the lightweight
  entry script, so the boot overlay appears immediately while the engine
  downloads and parses.
- Static repeats use `InstancedMesh`: plot bases, borders, furrows, signs,
  fence posts and rails, tree trunks and foliage, rocks and grass tufts.
- Locked signs, weeds and plot bases are rebuilt as small instanced batches only
  when a plot is unlocked; the newly unlocked tile is created once and reused.
- Wheat stages use shared geometries and instanced stalks, leaves and heads.
  Unlocked plots build crop views lazily, and stage meshes are toggled rather
  than rebuilt.
- Farm effects use a fixed pool of 36 particles; actions allocate no meshes.
- The sky dome keeps one reusable vertex-colour buffer and only rewrites it as
  the hour changes. Stars and fireflies are two fixed `Points` objects.
- Geometry and materials are shared and cached across the world and the rig.
- No textures, post-processing or real-time shadow maps are used.
- The stickman adds 21 small meshes and one fake contact-shadow mesh.
- Primary touch controls are at least 44 × 44 CSS pixels, including the modal
  close button, shop tabs and shop stepper buttons, for Android tap accuracy.
- Camera, character, crop and day/night updates are frame-rate independent and
  clamped after tab suspension.
- Saves are plain JSON written only after gameplay events (debounced), on a
  30-second interval and when the page is hidden. Nothing is written from the
  render loop.
- Loading restores the existing systems and refreshes plot visuals in place;
  locked plot tiles are removed rather than duplicated.
- The HUD clock updates only when the displayed minute or day changes, so the
  render loop does no per-frame DOM work for time.
- Keyboard state is cleared on blur, and touch state is cleared on pointer
  cancellation, window blur or tab hide.

## Testing

```sh
npm run test
```

The suite verifies the Phase 0 helpers, the 4×4 plot layout, inner-plot unlock
rules, camera framing/clamp limits, the flat farm terrain function, movement
acceleration/deceleration, diagonal speed normalisation, camera-relative
direction, turning, play bounds, barn collision, ground alignment, the joystick
dead zone/clamping, and the stickman rig and animation.

The Phase 3 tests cover:

- Game-clock accumulation and clamping, including matching growth for 60 fps
  and 10 fps simulations.
- Grass → ploughed → planted → growing → ready transitions.
- Locked-plot rejection and planting only in prepared soil.
- Seed consumption, empty seed supply, watering caps and moisture drain.
- Stage progression, slow growth in dry soil, growth pause and recovery.
- Harvest readiness, harvest/reset, produce yield and seed reward.
- Nearest-plot targeting, out-of-range rejection and obstacle blocking.

The Phase 4 tests cover:

- Adding and removing items, including unknown ids, zero, negative and
  fractional quantities.
- Atomic multi-item add/remove, so a failed stack leaves every quantity intact.
- Whole-coin spending, earning and insufficient-funds rejection.
- Configured seed and wheat prices, purchase totals and immediate stock/coin
  updates.
- Rejected purchases and sales, including overselling and invalid quantities.
- Quotes, affordable/available flags and live totals before confirmation.
- Shared seed state between the farm, inventory and HUD view.
- Harvest-to-inventory integration, the preserved seed reward and unchanged
  inventory when harvesting an immature crop.

The Phase 5 tests cover:

- The 50 / 75 / 100 price progression, custom curves and the maximum price.
- A successful unlock: correct deduction, updated balance, plot state, unlocked
  count and the next price.
- Rejection of already unlocked and missing plots without charging coins.
- Insufficient-funds rejection, with the plot left locked and the balance intact.
- Quote and context-action data, including the shortfall message and price.
- The full plough → plant → water → grow → harvest lifecycle on a newly
  unlocked plot.
- Starting hour/day/period, hour and day progression, midnight rollover and a
  complete day in the configured real duration.
- Frame-rate independence for the clock and lighting.
- Period boundary transitions and configurable day length/start time.
- Lighting interpolation, smoothness across the whole day, sun/moon visibility
  and positions, and night visibility.
- Invalid day/night configuration rejection.

The Phase 6 tests cover:

- Save serialization and JSON round-tripping.
- Deserialization of valid saves and rejection of corrupted JSON.
- Unsupported future schema versions and legacy migration with safe defaults.
- Invalid inventory quantities, unknown items and negative/fractional coins.
- Unknown, duplicate and missing plot ids, plus impossible crop/state pairs.
- Restoration of plot unlock state, crop growth, stage, moisture, coins,
  inventory, day/night time, player position/heading and camera settings.
- Atomic rejection of a bad farm payload without changing the live systems.
- Missing saves, read failures, quota/write failures and unavailable storage.
- Debounced autosave, periodic autosave, blocked autosave and immediate flush.
- Save status transitions and clearing only the game's own key.
- Full reset of coins, inventory, plots, time, player and camera.
- Plot tiles added for restored plots and removed on reset without duplication.

The plot resource tests cover:

- Re-locking tiles removes their meshes without disposing the shared tuft or
  furrow materials used by other tiles, props and crops.
- The per-tile soil material is still disposed, while shared geometries are
  left intact.
- Cached materials remain the same usable objects after a layout refresh.

The boot controller tests cover:

- Clearing the 20-second watchdog after the first successful frame.
- Retrying the engine import once when the first attempt fails.
- Keeping the original and retry import errors when both attempts fail.
- Not retrying after the watchdog has failed startup.
- No retry for `Game` construction or synchronous `Game.start` failures.
- Dynamic import failure, `Game` construction failure and synchronous
  `Game.start` failure producing an error panel.
- A first-frame timeout producing a visible error with reload guidance.
- Late timeouts never overwriting a game that already reached its first frame.
- Repeated failures producing a single error panel.

The camera pointer tests cover:

- Pointer tracking and drag state on pointer down.
- Dropping pointer and pinch state when capture is lost, so a later move is not
  read as part of the interrupted gesture.
- Releasing capture on pointer up, clearing state on pointer cancel and
  ignoring non-primary mouse buttons.
- Removing the capture-loss listener and clearing state on dispose.

The touch target tests cover:

- The modal close button staying at least 44 × 44 CSS pixels.
- Shop tabs staying at least 44 pixels tall.
- Shop stepper buttons and the quantity input staying at least 44 pixels tall.

These tests are pure JavaScript and need neither WebGL nor a browser. Rendering
and the panels are verified in the browser.

The renderer tests cover:

- Preferred WebGL renderer creation with correct context attributes.
- Conservative retry on the same canvas when the preferred attempt fails with a
  WebGL context error.
- No retry or relabeling of unrelated startup exceptions.
- Preservation of the original error when both attempts fail, including the
  fallback error property.
- Rejection of a missing renderer factory.
- Context-error detection matching only Three.js context-creation messages.
- Startup error formatting: plain errors, WebGL-specific failures and combined
  double-failure messages including the retry note.
- Non-Error values degraded gracefully without losing text.

## Production check

```sh
npm run build
npm run preview
```

Open the preview URL and confirm the farm, barn, plots, fence, stickman,
movement, collision, camera gestures and the full plough → plant → water →
harvest loop work without console errors. Then buy seeds, sell harvested wheat,
unlock a locked plot, watch the clock cross a period boundary and check that the
HUD chips, time display and all panels stay in sync.

For the save system, plant and water a crop, buy or sell something, unlock a
plot, wait for the HUD to show **Saved**, then reload the page. Confirm the
player position, camera, plots, crop growth, moisture, coins, inventory and
in-game day/time are restored. Use **Bag → Save now**, then **Bag → New game** to
confirm that only this game's progress is cleared. Corrupt the stored value in
the browser devtools to confirm the recovery dialog appears and that autosave
does not overwrite it before a choice is made.

## Roadmap

- **Phase 3:** ploughing, planting, watering, growth and harvesting. ✅
- **Phase 4:** inventory, coins and shop. ✅
- **Phase 5:** farm expansion and day/night cycle. ✅
- **Phase 7:** final QA, performance audit and release preparation (in progress).

## Assets and dependencies

All geometry is procedural, so there are no external art assets or asset
licences to manage. Runtime dependencies are limited to Three.js; Vite and
Vitest are development-only dependencies.
