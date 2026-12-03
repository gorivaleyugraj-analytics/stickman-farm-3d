import { InventorySystem } from '../economy/InventorySystem.js';
import {
  WHEAT_PRODUCE_ID,
  WHEAT_SEED_ID,
} from '../economy/items.js';
import { createPlotLayout } from '../world/layout.js';
import { CropGrowthSystem } from './CropGrowthSystem.js';
import { WHEAT } from './wheat.js';

export function getPlotLabel(plot) {
  return `${String.fromCharCode(65 + plot.row)}${plot.column + 1}`;
}

const RESTORABLE_STATES = new Set([
  'locked',
  'grass',
  'ploughed',
  'planted',
  'growing',
  'ready',
]);

/**
 * Authoritative farming state. Plot records are the single source of truth for
 * the UI and the 3D views; this module has no Three.js dependency.
 *
 * Seeds and harvested produce live in the shared InventorySystem. When no
 * inventory is supplied a private one is created so the farming system remains
 * usable on its own (for example in focused tests).
 */
export class FarmSystem {
  constructor({
    cropConfig = WHEAT,
    startingSeeds = cropConfig.startingSeeds,
    inventory = null,
  } = {}) {
    this.config = cropConfig;
    this.growth = new CropGrowthSystem(cropConfig);

    if (inventory) {
      this.inventory = inventory;
    } else {
      const seeds = Number.isFinite(startingSeeds)
        ? Math.max(0, Math.floor(startingSeeds))
        : 0;

      this.inventory = new InventorySystem({
        initial: { [WHEAT_SEED_ID]: seeds },
      });
    }

    this.events = [];

    this.plots = createPlotLayout().map((plot) => ({
      ...plot,
      state: plot.unlocked ? 'grass' : 'locked',
      moisture: 0,
      crop: null,
      stageIndex: 0,
      growthProgress: 0,
      dryNotified: false,
    }));

    this.plotById = new Map(this.plots.map((plot) => [plot.id, plot]));
  }

  getPlots() {
    return this.plots;
  }

  getPlot(id) {
    return this.plotById.get(id) ?? null;
  }

  getSeedCount() {
    return this.inventory.getQuantity(WHEAT_SEED_ID);
  }

  getProduceCount() {
    return this.inventory.getQuantity(WHEAT_PRODUCE_ID);
  }

  /** Restores every plot to the configured starting layout. */
  reset() {
    const defaults = createPlotLayout();
    const defaultById = new Map(defaults.map((plot) => [plot.id, plot]));

    for (const plot of this.plots) {
      const defaultsForPlot = defaultById.get(plot.id);
      const unlocked = defaultsForPlot?.unlocked ?? false;

      plot.unlocked = unlocked;
      plot.state = unlocked ? 'grass' : 'locked';
      plot.moisture = 0;
      plot.crop = null;
      plot.stageIndex = 0;
      plot.growthProgress = 0;
      plot.dryNotified = false;
    }

    this.events.length = 0;
    return { ok: true, message: 'Farm reset to its starting state.' };
  }

  /** Validates a saved plot record without mutating the authoritative plot. */
  normalizePlotRecord(plot, entry) {
    if (!entry || typeof entry !== 'object') {
      return { ok: false, message: `Plot ${plot.id} is missing.` };
    }

    if (typeof entry.unlocked !== 'boolean') {
      return { ok: false, message: `Plot ${plot.id} has an invalid unlock state.` };
    }

    if (!RESTORABLE_STATES.has(entry.state)) {
      return { ok: false, message: `Plot ${plot.id} has an invalid state.` };
    }

    if (
      !Number.isFinite(entry.moisture) ||
      entry.moisture < 0 ||
      entry.moisture > 1
    ) {
      return { ok: false, message: `Plot ${plot.id} has invalid moisture.` };
    }

    const sourceCrop = entry.crop ?? null;

    if (
      sourceCrop !== null &&
      (typeof sourceCrop !== 'object' ||
        sourceCrop.cropId !== this.config.id ||
        !Number.isFinite(sourceCrop.growthSeconds) ||
        sourceCrop.growthSeconds < 0 ||
        sourceCrop.growthSeconds > this.config.growthDurationSeconds)
    ) {
      return { ok: false, message: `Plot ${plot.id} has an invalid crop.` };
    }

    const crop = sourceCrop
      ? {
        cropId: sourceCrop.cropId,
        growthSeconds: sourceCrop.growthSeconds,
      }
      : null;

    if (!entry.unlocked) {
      if (
        entry.state !== 'locked' ||
        crop !== null ||
        Math.abs(entry.moisture) > 1e-6
      ) {
        return {
          ok: false,
          message: `Locked plot ${plot.id} has inconsistent state.`,
        };
      }

      return {
        ok: true,
        record: {
          id: plot.id,
          unlocked: false,
          state: 'locked',
          moisture: 0,
          crop: null,
          stageIndex: 0,
          growthProgress: 0,
          dryNotified: false,
        },
      };
    }

    if (entry.state === 'locked') {
      return {
        ok: false,
        message: `Unlocked plot ${plot.id} cannot be locked.`,
      };
    }

    if (entry.state === 'grass' || entry.state === 'ploughed') {
      if (crop !== null) {
        return {
          ok: false,
          message: `Plot ${plot.id} cannot hold a crop while ${entry.state}.`,
        };
      }
    } else if (crop === null) {
      return {
        ok: false,
        message: `Plot ${plot.id} is ${entry.state} but has no crop.`,
      };
    }

    let stageIndex = 0;
    let growthProgress = 0;

    if (crop) {
      growthProgress = this.growth.getProgress(crop);
      stageIndex = this.growth.getStageIndex(crop);
      const ready = this.growth.isReady(crop);
      const derivedState = ready
        ? 'ready'
        : stageIndex > 0
          ? 'growing'
          : 'planted';

      if (entry.state !== derivedState) {
        return {
          ok: false,
          message: `Plot ${plot.id} state does not match its crop growth.`,
        };
      }
    }

    return {
      ok: true,
      record: {
        id: plot.id,
        unlocked: true,
        state: entry.state,
        moisture: entry.moisture,
        crop,
        stageIndex,
        growthProgress,
        dryNotified: Boolean(entry.dryNotified),
      },
    };
  }

  /**
   * Atomically restores all plot records. The whole payload is validated before
   * any plot is touched, so a bad save cannot leave a partially restored farm.
   */
  restorePlots(entries) {
    if (!Array.isArray(entries) || entries.length !== this.plots.length) {
      return {
        ok: false,
        reason: 'invalid',
        message: 'The save must contain every farm plot.',
      };
    }

    const incoming = new Map();

    for (const entry of entries) {
      if (!entry || typeof entry.id !== 'string') {
        return {
          ok: false,
          reason: 'invalid',
          message: 'Every saved plot needs an id.',
        };
      }

      if (incoming.has(entry.id)) {
        return {
          ok: false,
          reason: 'invalid',
          message: `Duplicate plot id "${entry.id}".`,
        };
      }

      incoming.set(entry.id, entry);
    }

    const records = [];

    for (const plot of this.plots) {
      const entry = incoming.get(plot.id);

      if (!entry) {
        return {
          ok: false,
          reason: 'invalid',
          message: `Missing plot "${plot.id}".`,
        };
      }

      const normalized = this.normalizePlotRecord(plot, entry);

      if (!normalized.ok) {
        return { ...normalized, reason: 'invalid' };
      }

      records.push(normalized.record);
    }

    for (const record of records) {
      const plot = this.getPlot(record.id);

      plot.unlocked = record.unlocked;
      plot.state = record.state;
      plot.moisture = record.moisture;
      plot.crop = record.crop;
      plot.stageIndex = record.stageIndex;
      plot.growthProgress = record.growthProgress;
      plot.dryNotified = record.dryNotified;
    }

    this.events.length = 0;
    return { ok: true, message: 'Farm state restored.' };
  }

  /**
   * Makes a locked plot farmable. Pricing and payment live in
   * PlotExpansionSystem; this method only owns the authoritative plot state.
   */
  unlockPlot(plot) {
    const id = typeof plot === 'string' ? plot : plot?.id;
    const target = id ? this.getPlot(id) : null;

    if (!target) {
      return {
        ok: false,
        plot: null,
        message: 'That plot does not exist.',
      };
    }

    if (target.unlocked) {
      return {
        ok: false,
        plot: target,
        message: `Plot ${getPlotLabel(target)} is already unlocked.`,
      };
    }

    target.unlocked = true;
    target.state = 'grass';
    target.moisture = 0;
    target.crop = null;
    target.stageIndex = 0;
    target.growthProgress = 0;
    target.dryNotified = false;

    return {
      ok: true,
      plot: target,
      message: `Unlocked plot ${getPlotLabel(target)}.`,
    };
  }

  getActionForPlot(plot) {
    if (!plot) {
      return { id: null, label: 'MOVE', message: 'Walk closer to a plot.', tone: 'wait' };
    }

    if (!plot.unlocked || plot.state === 'locked') {
      return {
        id: null,
        label: 'LOCKED',
        message: 'This plot is locked.',
        tone: 'locked',
      };
    }

    if (plot.state === 'grass') {
      return {
        id: 'PLOUGH',
        label: 'PLOUGH',
        message: 'Plough the grass into soil.',
        tone: 'ready',
      };
    }

    if (plot.state === 'ploughed') {
      const seeds = this.getSeedCount();

      if (seeds <= 0) {
        return {
          id: null,
          label: 'PLANT',
          message: 'No wheat seeds left. Buy more at the shop.',
          tone: 'warning',
        };
      }

      return {
        id: 'PLANT',
        label: 'PLANT',
        message: `Plant wheat · ${seeds} seed${seeds === 1 ? '' : 's'} left.`,
        tone: 'ready',
      };
    }

    if (plot.state === 'ready') {
      return {
        id: 'HARVEST',
        label: 'HARVEST',
        message: 'Wheat is ready to harvest.',
        tone: 'harvest',
      };
    }

    if (plot.state === 'planted' || plot.state === 'growing') {
      const growthPercent = Math.round(plot.growthProgress * 100);
      const moisturePercent = Math.round(plot.moisture * 100);

      if (plot.moisture < this.config.water.actionThreshold) {
        return {
          id: 'WATER',
          label: 'WATER',
          message: `Soil ${moisturePercent}% · wheat ${growthPercent}% grown.`,
          tone: 'ready',
        };
      }

      return {
        id: null,
        label: plot.stageIndex >= 3 ? 'RIPENING' : 'GROWING',
        message: `Wheat ${growthPercent}% grown · soil ${moisturePercent}%.`,
        tone: 'wait',
      };
    }

    return {
      id: null,
      label: 'WAIT',
      message: 'Nothing to do here.',
      tone: 'wait',
    };
  }

  performAction(plot, actionId) {
    const action = this.getActionForPlot(plot);

    if (!plot || !action.id || action.id !== actionId) {
      return {
        ok: false,
        action: actionId,
        plot,
        message: action.message,
        tone: action.tone === 'ready' ? 'warning' : action.tone,
      };
    }

    const label = getPlotLabel(plot);

    if (actionId === 'PLOUGH') {
      plot.state = 'ploughed';
      plot.moisture = this.config.ploughMoisture;
      plot.crop = null;
      plot.stageIndex = 0;
      plot.growthProgress = 0;
      plot.dryNotified = false;

      return {
        ok: true,
        action: actionId,
        plot,
        message: `Ploughed plot ${label}.`,
        tone: 'success',
        effect: 'plough',
      };
    }

    if (actionId === 'PLANT') {
      const removal = this.inventory.remove(WHEAT_SEED_ID, 1);

      if (!removal.ok) {
        return {
          ok: false,
          action: actionId,
          plot,
          message: removal.message,
          tone: 'warning',
        };
      }

      plot.crop = this.growth.createCrop();
      plot.state = 'planted';
      plot.stageIndex = 0;
      plot.growthProgress = 0;
      plot.dryNotified = false;

      return {
        ok: true,
        action: actionId,
        plot,
        message: `Planted wheat in ${label}.`,
        tone: 'success',
        effect: 'plant',
      };
    }

    if (actionId === 'WATER') {
      plot.moisture = Math.min(
        1,
        plot.moisture + this.config.water.amount,
      );
      plot.dryNotified = false;

      return {
        ok: true,
        action: actionId,
        plot,
        message: `Watered plot ${label}.`,
        tone: 'success',
        effect: 'water',
      };
    }

    if (actionId === 'HARVEST') {
      const produce = this.config.yieldProduce ?? 1;
      const seeds = this.config.yieldSeeds ?? 0;
      const entries = [];

      if (produce > 0) {
        entries.push({ itemId: WHEAT_PRODUCE_ID, quantity: produce });
      }

      if (seeds > 0) {
        entries.push({ itemId: WHEAT_SEED_ID, quantity: seeds });
      }

      const added = entries.length > 0
        ? this.inventory.addMany(entries)
        : { ok: true };

      if (!added.ok) {
        return {
          ok: false,
          action: actionId,
          plot,
          message: `Harvest failed: ${added.message}`,
          tone: 'warning',
        };
      }

      plot.crop = null;
      plot.state = 'ploughed';
      plot.moisture = this.config.ploughMoisture;
      plot.stageIndex = 0;
      plot.growthProgress = 0;
      plot.dryNotified = false;

      const rewards = [];

      if (produce > 0) {
        rewards.push(`+${produce} wheat`);
      }

      if (seeds > 0) {
        rewards.push(`+${seeds} seed${seeds === 1 ? '' : 's'}`);
      }

      return {
        ok: true,
        action: actionId,
        plot,
        message: `Harvested wheat from ${label} · ${rewards.join(' · ')}.`,
        tone: 'success',
        effect: 'harvest',
      };
    }

    return {
      ok: false,
      action: actionId,
      plot,
      message: 'Nothing to do here.',
      tone: 'warning',
    };
  }

  update(deltaSeconds) {
    const dt = Math.max(0, Number(deltaSeconds) || 0);

    if (dt === 0) {
      return;
    }

    const water = this.config.water;

    for (let i = 0; i < this.plots.length; i += 1) {
      const plot = this.plots[i];

      if (!plot.crop || plot.state === 'ready') {
        continue;
      }

      const previousStage = plot.stageIndex;
      this.growth.advance(plot.crop, dt, plot.moisture);

      if (!this.growth.isReady(plot.crop)) {
        plot.moisture = Math.max(
          0,
          plot.moisture - water.drainPerSecond * dt,
        );
      }

      plot.growthProgress = this.growth.getProgress(plot.crop);
      plot.stageIndex = this.growth.getStageIndex(plot.crop);

      const ready = this.growth.isReady(plot.crop);
      const wasReady = plot.state === 'ready';

      if (ready) {
        plot.state = 'ready';
      } else if (plot.stageIndex > 0) {
        plot.state = 'growing';
      } else {
        plot.state = 'planted';
      }

      if (plot.stageIndex > previousStage && !ready) {
        const stage = this.config.stages[plot.stageIndex];
        this.events.push({
          type: 'stage',
          plot,
          stageIndex: plot.stageIndex,
          message: `Wheat in ${getPlotLabel(plot)} is ${stage.name.toLowerCase()}.`,
        });
      }

      if (ready && !wasReady) {
        this.events.push({
          type: 'ready',
          plot,
          message: `Wheat in ${getPlotLabel(plot)} is ready to harvest.`,
        });
      }

      const dry = plot.moisture <= water.dryThreshold;

      if (dry && !plot.dryNotified && !ready) {
        plot.dryNotified = true;
        this.events.push({
          type: 'thirsty',
          plot,
          message: `Wheat in ${getPlotLabel(plot)} needs water.`,
        });
      } else if (!dry) {
        plot.dryNotified = false;
      }
    }
  }

  drainEvents(handler) {
    for (let i = 0; i < this.events.length; i += 1) {
      handler(this.events[i]);
    }

    this.events.length = 0;
  }
}
