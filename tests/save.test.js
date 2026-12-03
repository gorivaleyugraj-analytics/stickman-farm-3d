import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DayNightSystem } from '../src/daynight/DayNightSystem.js';
import { EconomySystem } from '../src/economy/EconomySystem.js';
import { InventorySystem } from '../src/economy/InventorySystem.js';
import { CharacterController } from '../src/entities/CharacterController.js';
import { FarmSystem } from '../src/farming/FarmSystem.js';
import { Plots } from '../src/world/Plots.js';
import {
  applyGameState,
  captureGameState,
  resetGameState,
} from '../src/save/gameState.js';
import { SaveSystem } from '../src/save/SaveSystem.js';
import {
  SAVE_KEY,
  SAVE_VERSION,
  parseSave,
  serializeSave,
  validateSaveData,
} from '../src/save/saveSchema.js';

function createFakeCamera() {
  return {
    desiredYaw: 0,
    desiredPitch: 0.9,
    desiredDistance: 16.5,
    userAdjustedZoom: false,
    restored: null,
    resetCalled: false,
    restore(state) {
      this.restored = { ...state };
      this.desiredYaw = state.yaw;
      this.desiredPitch = state.pitch;
      this.desiredDistance = state.distance;
      this.userAdjustedZoom = state.userAdjustedZoom;
    },
    reset() {
      this.resetCalled = true;
      this.desiredYaw = 0;
      this.desiredPitch = 0.9;
      this.desiredDistance = 16.5;
      this.userAdjustedZoom = false;
    },
  };
}

function createSystems() {
  const inventory = new InventorySystem({
    initial: { wheatSeed: 6, wheat: 0 },
  });
  const economy = new EconomySystem({ startingCoins: 100 });
  const farm = new FarmSystem({ inventory });
  const dayNight = new DayNightSystem();
  const controller = new CharacterController({
    spawn: { x: 0, z: 7.4, heading: Math.PI },
    bounds: { minX: -20, maxX: 20, minZ: -20, maxZ: 20 },
    obstacles: [],
    groundHeight: () => 0,
  });
  const cameraRig = createFakeCamera();

  return { inventory, economy, farm, dayNight, controller, cameraRig };
}

function capture(systems) {
  return captureGameState(systems);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createStorage(initial = {}) {
  const map = new Map(Object.entries(initial));

  return {
    map,
    getItem: vi.fn((key) => (map.has(key) ? map.get(key) : null)),
    setItem: vi.fn((key, value) => {
      map.set(key, value);
    }),
    removeItem: vi.fn((key) => {
      map.delete(key);
    }),
  };
}

function createPopulatedSave() {
  const systems = createSystems();
  const plot = systems.farm.getPlot('plot-0-0');

  plot.unlocked = true;
  plot.state = 'growing';
  plot.moisture = 0.62;
  plot.crop = { cropId: 'wheat', growthSeconds: 30 };
  plot.stageIndex = 1;
  plot.growthProgress = 0.5;

  systems.inventory.add('wheat', 3);
  systems.economy.spend(25);
  systems.dayNight.setTime(14.25, 3);
  systems.controller.restore({ x: 4.5, z: 2.25, heading: 1.1 });
  systems.cameraRig.desiredYaw = 1.2;
  systems.cameraRig.desiredPitch = 0.75;
  systems.cameraRig.desiredDistance = 21;
  systems.cameraRig.userAdjustedZoom = true;

  return { systems, data: capture(systems) };
}

describe('save serialization and validation', () => {
  it('round-trips a valid save through JSON', () => {
    const { data } = createPopulatedSave();
    const serialized = serializeSave(data);

    expect(serialized.ok).toBe(true);

    const parsed = parseSave(serialized.json);

    expect(parsed.ok).toBe(true);
    expect(parsed.data).toEqual(data);
  });

  it('rejects corrupted JSON', () => {
    expect(parseSave('{not json').reason).toBe('corrupt');
    expect(parseSave('').reason).toBe('corrupt');
    expect(parseSave('null').reason).toBe('invalid');
  });

  it('rejects an unsupported future schema version', () => {
    const { data } = createPopulatedSave();
    const result = parseSave(JSON.stringify({ ...data, version: 999 }));

    expect(result.ok).toBe(false);
    expect(result.reason).toBe('future');
  });

  it('migrates a legacy unversioned save and fills defaults', () => {
    const { data } = createPopulatedSave();
    const legacy = clone(data);

    delete legacy.version;
    delete legacy.savedAt;
    delete legacy.settings;

    const result = parseSave(JSON.stringify(legacy));

    expect(result.ok).toBe(true);
    expect(result.data.version).toBe(SAVE_VERSION);
    expect(result.data.savedAt).toBeNull();
    expect(result.data.settings).toEqual({});
  });

  it('rejects invalid inventory quantities and unknown items', () => {
    const { data } = createPopulatedSave();
    const negative = clone(data);
    negative.inventory.wheatSeed = -1;
    expect(validateSaveData(negative).ok).toBe(false);

    const fractional = clone(data);
    fractional.inventory.wheat = 1.5;
    expect(validateSaveData(fractional).ok).toBe(false);

    const unknown = clone(data);
    unknown.inventory.gold = 5;
    expect(validateSaveData(unknown).ok).toBe(false);
  });

  it('rejects invalid coin balances', () => {
    const { data } = createPopulatedSave();
    const negative = clone(data);
    negative.economy.coins = -10;
    expect(validateSaveData(negative).ok).toBe(false);

    const fractional = clone(data);
    fractional.economy.coins = 2.5;
    expect(validateSaveData(fractional).ok).toBe(false);
  });

  it('rejects unknown, duplicate and missing plot ids', () => {
    const { data } = createPopulatedSave();

    const unknown = clone(data);
    unknown.farm.plots[0].id = 'plot-9-9';
    expect(validateSaveData(unknown).ok).toBe(false);

    const duplicate = clone(data);
    duplicate.farm.plots[1].id = duplicate.farm.plots[0].id;
    expect(validateSaveData(duplicate).ok).toBe(false);

    const missing = clone(data);
    missing.farm.plots.pop();
    expect(validateSaveData(missing).ok).toBe(false);
  });

  it('rejects impossible crop states', () => {
    const { data } = createPopulatedSave();

    const readyWithoutCrop = clone(data);
    const grass = readyWithoutCrop.farm.plots.find(
      (plot) => plot.id === 'plot-1-1',
    );
    grass.state = 'ready';
    grass.crop = null;
    expect(validateSaveData(readyWithoutCrop).ok).toBe(false);

    const cropOnGrass = clone(data);
    const grassPlot = cropOnGrass.farm.plots.find(
      (plot) => plot.id === 'plot-1-1',
    );
    grassPlot.state = 'grass';
    grassPlot.crop = { cropId: 'wheat', growthSeconds: 10 };
    expect(validateSaveData(cropOnGrass).ok).toBe(false);

    const mismatchedStage = clone(data);
    const growing = mismatchedStage.farm.plots.find(
      (plot) => plot.id === 'plot-0-0',
    );
    growing.state = 'ready';
    expect(validateSaveData(mismatchedStage).ok).toBe(false);
  });

  it('accepts a save with optional player and camera sections omitted', () => {
    const { data } = createPopulatedSave();
    const minimal = clone(data);

    delete minimal.player;

    const result = validateSaveData(minimal);

    expect(result.ok).toBe(true);
    expect(result.data.player.x).toBe(0);
    expect(result.data.player.camera).toBeTruthy();
  });

  it('never rounds crop growth across a stage boundary', () => {
    const systems = createSystems();
    const plot = systems.farm.getPlot('plot-1-1');

    plot.state = 'planted';
    plot.crop = { cropId: 'wheat', growthSeconds: 11.9998 };
    plot.stageIndex = 0;
    plot.growthProgress = 11.9998 / 60;

    const result = serializeSave(capture(systems));

    expect(result.ok).toBe(true);
    expect(
      result.data.farm.plots.find((entry) => entry.id === 'plot-1-1').state,
    ).toBe('planted');
  });
});

describe('save restoration', () => {
  it('restores player, farm, inventory, economy, time and camera', () => {
    const { data } = createPopulatedSave();
    const target = createSystems();
    const result = applyGameState(data, target);

    expect(result.ok).toBe(true);

    const plot = target.farm.getPlot('plot-0-0');

    expect(plot.unlocked).toBe(true);
    expect(plot.state).toBe('growing');
    expect(plot.moisture).toBeCloseTo(0.62);
    expect(plot.crop.cropId).toBe('wheat');
    expect(plot.crop.growthSeconds).toBeCloseTo(30);
    expect(plot.stageIndex).toBe(1);
    expect(plot.growthProgress).toBeCloseTo(0.5);

    const locked = target.farm.getPlot('plot-0-1');
    expect(locked.unlocked).toBe(false);
    expect(locked.state).toBe('locked');
    expect(locked.crop).toBeNull();

    expect(target.inventory.getQuantity('wheatSeed')).toBe(6);
    expect(target.inventory.getQuantity('wheat')).toBe(3);
    expect(target.economy.getBalance()).toBe(75);
    expect(target.dayNight.day).toBe(3);
    expect(target.dayNight.hour).toBeCloseTo(14.25);
    expect(target.dayNight.period.id).toBe('day');

    expect(target.controller.state.x).toBeCloseTo(4.5);
    expect(target.controller.state.z).toBeCloseTo(2.25);
    expect(target.controller.state.heading).toBeCloseTo(1.1);

    expect(target.cameraRig.restored).toEqual({
      yaw: 1.2,
      pitch: 0.75,
      distance: 21,
      userAdjustedZoom: true,
    });
  });

  it('clamps a restored player pose to the playable area', () => {
    const systems = createSystems();

    systems.controller.restore({ x: 999, z: -999, heading: 2 });

    expect(systems.controller.state.x).toBe(20);
    expect(systems.controller.state.z).toBe(-20);
    expect(systems.controller.state.heading).toBe(2);
  });

  it('restores a ready crop at full growth', () => {
    const systems = createSystems();
    const plot = systems.farm.getPlot('plot-1-1');

    plot.state = 'ready';
    plot.crop = { cropId: 'wheat', growthSeconds: 60 };
    plot.stageIndex = 3;
    plot.growthProgress = 1;

    const data = capture(systems);
    const target = createSystems();
    const result = applyGameState(data, target);
    const restored = target.farm.getPlot('plot-1-1');

    expect(result.ok).toBe(true);
    expect(restored.state).toBe('ready');
    expect(restored.growthProgress).toBe(1);
    expect(restored.stageIndex).toBe(3);
    expect(restored.crop.growthSeconds).toBe(60);
  });

  it('leaves the target untouched when the farm payload is invalid', () => {
    const { data } = createPopulatedSave();
    const target = createSystems();
    const invalid = clone(data);

    invalid.farm.plots.pop();

    const result = applyGameState(invalid, target);

    expect(result.ok).toBe(false);
    expect(target.farm.getPlot('plot-0-0').unlocked).toBe(false);
    expect(target.economy.getBalance()).toBe(100);
  });
});

describe('SaveSystem storage behaviour', () => {
  it('loads a valid save from storage', () => {
    const { data } = createPopulatedSave();
    const storage = createStorage({ [SAVE_KEY]: JSON.stringify(data) });
    const system = new SaveSystem({ storage });

    const result = system.load();

    expect(result.ok).toBe(true);
    expect(system.getStatus()).toBe('saved');
  });

  it('reports a missing save without failing', () => {
    const system = new SaveSystem({ storage: createStorage() });
    const result = system.load();

    expect(result.ok).toBe(false);
    expect(result.reason).toBe('missing');
    expect(system.getStatus()).toBe('idle');
  });

  it('reports corrupted storage and does not write over it', () => {
    const storage = createStorage({ [SAVE_KEY]: '{broken' });
    const system = new SaveSystem({ storage });

    const result = system.load();

    expect(result.reason).toBe('corrupt');
    expect(system.getStatus()).toBe('failed');
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('reports a future schema version', () => {
    const { data } = createPopulatedSave();
    const storage = createStorage({
      [SAVE_KEY]: JSON.stringify({ ...data, version: 999 }),
    });
    const system = new SaveSystem({ storage });

    expect(system.load().reason).toBe('future');
    expect(system.getStatus()).toBe('failed');
  });

  it('handles read failures, write failures and unavailable storage', () => {
    const readFailure = createStorage();
    readFailure.getItem = vi.fn(() => {
      throw new Error('blocked');
    });
    const readSystem = new SaveSystem({ storage: readFailure });
    expect(readSystem.load().reason).toBe('storage');
    expect(readSystem.getStatus()).toBe('failed');

    const { data } = createPopulatedSave();
    const writeFailure = createStorage();
    writeFailure.setItem = vi.fn(() => {
      const error = new Error('full');
      error.name = 'QuotaExceededError';
      throw error;
    });
    const onError = vi.fn();
    const writeSystem = new SaveSystem({ storage: writeFailure, onError });
    const writeResult = writeSystem.save(data);

    expect(writeResult.ok).toBe(false);
    expect(writeResult.reason).toBe('quota');
    expect(writeSystem.getStatus()).toBe('failed');
    expect(onError).toHaveBeenCalledTimes(1);

    const unavailable = new SaveSystem({ storage: null });
    expect(unavailable.isAvailable()).toBe(false);
    expect(unavailable.load().reason).toBe('unavailable');
    expect(unavailable.save(data).reason).toBe('unavailable');
  });

  it('never writes invalid save data', () => {
    const { data } = createPopulatedSave();
    const storage = createStorage();
    const system = new SaveSystem({ storage });
    const invalid = clone(data);

    invalid.economy.coins = -1;

    const result = system.save(invalid);

    expect(result.ok).toBe(false);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(system.getStatus()).toBe('failed');
  });

  it('clears only its own key', () => {
    const storage = createStorage({
      [SAVE_KEY]: '{}',
      'unrelated-key': 'keep me',
    });
    const system = new SaveSystem({ storage });
    const result = system.clear();

    expect(result.ok).toBe(true);
    expect(storage.removeItem).toHaveBeenCalledWith(SAVE_KEY);
    expect(storage.map.has('unrelated-key')).toBe(true);
    expect(storage.map.has(SAVE_KEY)).toBe(false);
    expect(system.getStatus()).toBe('idle');
  });

  it('reports saving and saved status transitions', () => {
    const { data } = createPopulatedSave();
    const storage = createStorage();
    const statuses = [];
    const system = new SaveSystem({
      storage,
      onStatusChange: (status) => statuses.push(status),
    });

    const result = system.save(data);

    expect(result.ok).toBe(true);
    expect(statuses).toEqual(['saving', 'saved']);
  });
});

describe('autosave triggers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces repeated dirty marks into one write', () => {
    const { data } = createPopulatedSave();
    const storage = createStorage();
    const system = new SaveSystem({ storage, debounceMs: 100 });

    system.markDirty(() => data);
    vi.advanceTimersByTime(50);
    system.markDirty(() => data);
    vi.advanceTimersByTime(99);

    expect(storage.setItem).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);

    expect(storage.setItem).toHaveBeenCalledTimes(1);
    expect(system.getStatus()).toBe('saved');
  });

  it('saves periodically while autosave is running', () => {
    const { data } = createPopulatedSave();
    const storage = createStorage();
    const system = new SaveSystem({ storage, intervalMs: 1000 });

    system.startAutoSave(() => data);
    vi.advanceTimersByTime(1000);

    expect(storage.setItem).toHaveBeenCalledTimes(1);

    system.stopAutoSave();
    vi.advanceTimersByTime(2000);

    expect(storage.setItem).toHaveBeenCalledTimes(1);
  });

  it('does not autosave while blocked', () => {
    const { data } = createPopulatedSave();
    const storage = createStorage();
    const system = new SaveSystem({ storage, debounceMs: 100 });

    system.setBlocked(true, 'corrupt');
    system.markDirty(() => data);
    vi.advanceTimersByTime(5000);

    expect(storage.setItem).not.toHaveBeenCalled();
    expect(system.flush()).toEqual({
      ok: false,
      reason: 'blocked',
      skipped: true,
    });
  });

  it('saves immediately with saveNow and flushes pending changes', () => {
    const { data } = createPopulatedSave();
    const storage = createStorage();
    const system = new SaveSystem({ storage, debounceMs: 100 });

    expect(system.saveNow(() => data).ok).toBe(true);
    expect(storage.setItem).toHaveBeenCalledTimes(1);

    system.markDirty(() => data);
    expect(system.flush().ok).toBe(true);
    expect(storage.setItem).toHaveBeenCalledTimes(2);
  });
});

describe('native timer binding', () => {
  function createNativeLikeTimers() {
    const calls = [];

    function requireGlobal(name) {
      if (this !== globalThis) {
        throw new TypeError(`Illegal invocation (${name})`);
      }
    }

    return {
      calls,
      setTimeoutFn(callback, delay) {
        requireGlobal.call(this, 'setTimeout');
        calls.push(['setTimeout', delay]);
        return 101;
      },
      clearTimeoutFn(id) {
        requireGlobal.call(this, 'clearTimeout');
        calls.push(['clearTimeout', id]);
      },
      setIntervalFn(callback, delay) {
        requireGlobal.call(this, 'setInterval');
        calls.push(['setInterval', delay]);
        return 202;
      },
      clearIntervalFn(id) {
        requireGlobal.call(this, 'clearInterval');
        calls.push(['clearInterval', id]);
      },
    };
  }

  it('invokes timer functions with the global receiver', () => {
    const timers = createNativeLikeTimers();
    const system = new SaveSystem({
      storage: createStorage(),
      debounceMs: 50,
      intervalMs: 100,
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
      setIntervalFn: timers.setIntervalFn,
      clearIntervalFn: timers.clearIntervalFn,
    });

    expect(() => system.markDirty(() => ({}))).not.toThrow();
    expect(() => system.startAutoSave(() => ({}))).not.toThrow();
    expect(() => system.stopAutoSave()).not.toThrow();

    expect(timers.calls).toEqual([
      ['setTimeout', 50],
      ['setInterval', 100],
      ['clearInterval', 202],
      ['clearTimeout', 101],
    ]);
  });
});

describe('reset behaviour', () => {
  it('restores every system to its configured starting values', () => {
    const { systems } = createPopulatedSave();

    systems.farm.getPlot('plot-0-1').unlocked = true;
    systems.farm.getPlot('plot-0-1').state = 'ploughed';

    const result = resetGameState(systems);

    expect(result.ok).toBe(true);
    expect(systems.economy.getBalance()).toBe(100);
    expect(systems.inventory.getQuantity('wheatSeed')).toBe(6);
    expect(systems.inventory.getQuantity('wheat')).toBe(0);
    expect(systems.dayNight.day).toBe(1);
    expect(systems.dayNight.hour).toBe(8);
    expect(systems.controller.state.x).toBe(0);
    expect(systems.controller.state.z).toBeCloseTo(7.4);
    expect(systems.controller.state.heading).toBeCloseTo(Math.PI);
    expect(systems.cameraRig.resetCalled).toBe(true);

    const inner = systems.farm.getPlot('plot-1-1');
    const outer = systems.farm.getPlot('plot-0-0');

    expect(inner.unlocked).toBe(true);
    expect(inner.state).toBe('grass');
    expect(inner.crop).toBeNull();
    expect(inner.moisture).toBe(0);
    expect(outer.unlocked).toBe(false);
    expect(outer.state).toBe('locked');
    expect(outer.crop).toBeNull();
  });
});

describe('plot visuals after loading and resetting', () => {
  it('adds tiles for restored plots and removes them again on reset', () => {
    const { data } = createPopulatedSave();
    const systems = createSystems();
    const view = new Plots({ farm: systems.farm });

    expect(view.tiles.size).toBe(4);

    expect(applyGameState(data, systems).ok).toBe(true);
    view.refreshLayout();
    view.syncAll();

    expect(view.tiles.size).toBe(5);
    expect(view.tiles.has('plot-0-0')).toBe(true);

    view.refreshLayout();
    view.syncAll();

    expect(view.tiles.size).toBe(5);

    resetGameState(systems);
    view.refreshLayout();

    expect(view.tiles.size).toBe(4);
    expect(view.tiles.has('plot-0-0')).toBe(false);
  });
});
