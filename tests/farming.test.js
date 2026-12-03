import { describe, expect, it } from 'vitest';

import { GameClock } from '../src/core/GameClock.js';
import { CropGrowthSystem } from '../src/farming/CropGrowthSystem.js';
import { FarmSystem, getPlotLabel } from '../src/farming/FarmSystem.js';
import {
  PlotInteractionSystem,
  segmentIntersectsBox,
} from '../src/farming/PlotInteractionSystem.js';
import { WHEAT } from '../src/farming/wheat.js';

const BASE_WATER = {
  ...WHEAT.water,
  drainPerSecond: 0.1,
};

const TEST_CROP = {
  ...WHEAT,
  growthDurationSeconds: 10,
  startingSeeds: 3,
  water: BASE_WATER,
};

const NO_DRAIN_CROP = {
  ...TEST_CROP,
  water: {
    ...BASE_WATER,
    drainPerSecond: 0,
  },
};

function createFarm(cropConfig = TEST_CROP, options = {}) {
  return new FarmSystem({ cropConfig, ...options });
}

function preparePlantedPlot(farm, id = 'plot-1-1') {
  const plot = farm.getPlot(id);
  farm.performAction(plot, 'PLOUGH');
  farm.performAction(plot, 'PLANT');
  return plot;
}

describe('GameClock', () => {
  it('accumulates elapsed game time independently of frame rate', () => {
    const smooth = new GameClock();
    const coarse = new GameClock();

    for (let i = 0; i < 60; i += 1) {
      smooth.update(1 / 60);
    }

    for (let i = 0; i < 10; i += 1) {
      coarse.update(0.1);
    }

    expect(smooth.elapsed).toBeCloseTo(1, 8);
    expect(coarse.elapsed).toBeCloseTo(1, 8);
  });

  it('clamps large frame gaps', () => {
    const clock = new GameClock({ maxDelta: 0.1 });

    expect(clock.update(5)).toBeCloseTo(0.1);
    expect(clock.update(-2)).toBe(0);
    expect(clock.elapsed).toBeCloseTo(0.1);
  });
});

describe('CropGrowthSystem', () => {
  const growth = new CropGrowthSystem(TEST_CROP);

  it('maps progress to the configured visual stages', () => {
    const crop = { cropId: 'wheat', growthSeconds: 0 };

    expect(growth.getStageIndex(crop)).toBe(0);

    crop.growthSeconds = 2;
    expect(growth.getStageIndex(crop)).toBe(1);

    crop.growthSeconds = 6;
    expect(growth.getStageIndex(crop)).toBe(2);

    crop.growthSeconds = 9;
    expect(growth.getStageIndex(crop)).toBe(3);

    crop.growthSeconds = 10;
    expect(growth.isReady(crop)).toBe(true);
    expect(growth.getProgress(crop)).toBe(1);
  });

  it('slows and pauses growth as moisture falls', () => {
    expect(growth.getGrowthRate(1)).toBe(1);
    expect(growth.getGrowthRate(0.4)).toBe(0.5);
    expect(growth.getGrowthRate(0.1)).toBe(0);
  });
});

describe('FarmSystem plot states', () => {
  it('starts with four unlocked grass plots and twelve locked plots', () => {
    const farm = createFarm();
    const unlocked = farm.getPlots().filter((plot) => plot.unlocked);
    const locked = farm.getPlots().filter((plot) => !plot.unlocked);

    expect(unlocked).toHaveLength(4);
    expect(locked).toHaveLength(12);
    expect(unlocked.every((plot) => plot.state === 'grass')).toBe(true);
    expect(locked.every((plot) => plot.state === 'locked')).toBe(true);
    expect(getPlotLabel(farm.getPlot('plot-1-1'))).toBe('B2');
  });

  it('transitions grass to ploughed soil', () => {
    const farm = createFarm();
    const plot = farm.getPlot('plot-1-1');

    expect(farm.getActionForPlot(plot).id).toBe('PLOUGH');

    const result = farm.performAction(plot, 'PLOUGH');

    expect(result.ok).toBe(true);
    expect(plot.state).toBe('ploughed');
    expect(plot.moisture).toBeCloseTo(TEST_CROP.ploughMoisture);
  });

  it('rejects all actions on locked plots', () => {
    const farm = createFarm();
    const locked = farm.getPlot('plot-0-0');
    const action = farm.getActionForPlot(locked);

    expect(action.id).toBeNull();
    expect(action.label).toBe('LOCKED');

    const result = farm.performAction(locked, 'PLOUGH');

    expect(result.ok).toBe(false);
    expect(locked.state).toBe('locked');
  });
});

describe('FarmSystem planting and watering', () => {
  it('only plants wheat in prepared soil', () => {
    const farm = createFarm();
    const plot = farm.getPlot('plot-1-1');

    expect(farm.performAction(plot, 'PLANT').ok).toBe(false);
    expect(plot.state).toBe('grass');

    farm.performAction(plot, 'PLOUGH');
    const result = farm.performAction(plot, 'PLANT');

    expect(result.ok).toBe(true);
    expect(plot.state).toBe('planted');
    expect(plot.crop.cropId).toBe('wheat');
    expect(farm.getSeedCount()).toBe(TEST_CROP.startingSeeds - 1);
  });

  it('rejects planting when no seeds remain', () => {
    const farm = createFarm(TEST_CROP, { startingSeeds: 0 });
    const plot = farm.getPlot('plot-1-1');

    farm.performAction(plot, 'PLOUGH');
    const action = farm.getActionForPlot(plot);

    expect(action.id).toBeNull();
    expect(action.label).toBe('PLANT');
    expect(action.message).toContain('No wheat seeds');

    const result = farm.performAction(plot, 'PLANT');

    expect(result.ok).toBe(false);
    expect(plot.state).toBe('ploughed');
    expect(plot.crop).toBeNull();
  });

  it('waters planted crops, caps moisture and refuses a second watering when full', () => {
    const farm = createFarm();
    const plot = preparePlantedPlot(farm);

    expect(farm.getActionForPlot(plot).id).toBe('WATER');

    const first = farm.performAction(plot, 'WATER');

    expect(first.ok).toBe(true);
    expect(plot.moisture).toBe(1);
    expect(farm.getActionForPlot(plot).id).toBeNull();

    const second = farm.performAction(plot, 'WATER');

    expect(second.ok).toBe(false);
    expect(plot.moisture).toBe(1);
  });

  it('drains moisture over game time', () => {
    const farm = createFarm();
    const plot = preparePlantedPlot(farm);

    farm.performAction(plot, 'WATER');
    farm.update(1);

    expect(plot.moisture).toBeCloseTo(0.9, 6);
    expect(plot.crop.growthSeconds).toBeCloseTo(1, 6);
  });
});

describe('FarmSystem growth and harvest', () => {
  it('advances through growth stages and becomes ready', () => {
    const farm = createFarm(NO_DRAIN_CROP);
    const plot = preparePlantedPlot(farm);

    farm.performAction(plot, 'WATER');
    farm.update(1);
    expect(plot.state).toBe('planted');
    expect(plot.stageIndex).toBe(0);

    farm.update(1);
    expect(plot.state).toBe('growing');
    expect(plot.stageIndex).toBe(1);

    farm.update(4);
    expect(plot.stageIndex).toBe(2);

    farm.update(3);
    expect(plot.stageIndex).toBe(3);
    expect(plot.state).toBe('growing');

    farm.update(1);
    expect(plot.state).toBe('ready');
    expect(farm.getActionForPlot(plot).id).toBe('HARVEST');
  });

  it('pauses growth completely when the soil is dry', () => {
    const farm = createFarm();
    const plot = preparePlantedPlot(farm);

    farm.update(1);
    const slowGrowth = plot.crop.growthSeconds;

    expect(slowGrowth).toBeGreaterThan(0);
    expect(slowGrowth).toBeLessThan(1);

    plot.moisture = 0.1;
    farm.update(2);

    expect(plot.crop.growthSeconds).toBeCloseTo(slowGrowth, 6);

    farm.performAction(plot, 'WATER');
    farm.update(1);

    expect(plot.crop.growthSeconds).toBeCloseTo(slowGrowth + 1, 6);
  });

  it('emits stage, ready and thirst events once', () => {
    const farm = createFarm(NO_DRAIN_CROP);
    const plot = preparePlantedPlot(farm);
    const events = [];

    farm.performAction(plot, 'WATER');
    farm.update(2);
    farm.drainEvents((event) => events.push(event.type));

    expect(events).toContain('stage');

    farm.update(8);
    farm.drainEvents((event) => events.push(event.type));

    expect(events).toContain('ready');

    const dryFarm = createFarm();
    const dryPlot = preparePlantedPlot(dryFarm);
    const dryEvents = [];

    dryFarm.performAction(dryPlot, 'WATER');

    for (let i = 0; i < 100; i += 1) {
      dryFarm.update(0.1);
    }

    dryFarm.drainEvents((event) => dryEvents.push(event.type));

    for (let i = 0; i < 100; i += 1) {
      dryFarm.update(0.1);
    }

    dryFarm.drainEvents((event) => dryEvents.push(event.type));

    expect(dryEvents.filter((type) => type === 'thirsty')).toHaveLength(1);
  });

  it('harvests only ready wheat and returns the plot to prepared soil', () => {
    const farm = createFarm(NO_DRAIN_CROP);
    const plot = preparePlantedPlot(farm);

    farm.performAction(plot, 'WATER');
    farm.update(9);

    expect(plot.state).toBe('growing');
    expect(farm.performAction(plot, 'HARVEST').ok).toBe(false);

    farm.update(1);
    expect(plot.state).toBe('ready');

    const seedsBefore = farm.getSeedCount();
    const result = farm.performAction(plot, 'HARVEST');

    expect(result.ok).toBe(true);
    expect(plot.state).toBe('ploughed');
    expect(plot.crop).toBeNull();
    expect(plot.growthProgress).toBe(0);
    expect(farm.getSeedCount()).toBe(seedsBefore + TEST_CROP.yieldSeeds);
  });

  it('produces the same growth for different frame rates', () => {
    const smooth = createFarm(TEST_CROP);
    const coarse = createFarm(TEST_CROP);
    const smoothPlot = preparePlantedPlot(smooth);
    const coarsePlot = preparePlantedPlot(coarse);

    smooth.performAction(smoothPlot, 'WATER');
    coarse.performAction(coarsePlot, 'WATER');

    for (let i = 0; i < 300; i += 1) {
      smooth.update(1 / 60);
    }

    for (let i = 0; i < 50; i += 1) {
      coarse.update(0.1);
    }

    expect(smoothPlot.crop.growthSeconds).toBeCloseTo(
      coarsePlot.crop.growthSeconds,
      5,
    );
    expect(smoothPlot.moisture).toBeCloseTo(coarsePlot.moisture, 5);
  });
});

describe('PlotInteractionSystem', () => {
  it('selects the nearest plot within range', () => {
    const farm = createFarm();
    const interaction = new PlotInteractionSystem({ farm });

    const target = interaction.update(-1.5, -0.1);

    expect(target?.id).toBe('plot-1-1');
  });

  it('returns no target when the player is too far away', () => {
    const farm = createFarm();
    const interaction = new PlotInteractionSystem({ farm });

    expect(interaction.update(0, 7.4)).toBeNull();
  });

  it('targets locked plots so the UI can explain the lock', () => {
    const farm = createFarm();
    const interaction = new PlotInteractionSystem({ farm });

    const target = interaction.update(-4.5, -3.0);

    expect(target?.id).toBe('plot-0-0');
    expect(farm.getActionForPlot(target).label).toBe('LOCKED');
  });

  it('rejects plots hidden behind an obstacle', () => {
    const farm = createFarm();
    const blocked = new PlotInteractionSystem({
      farm,
      range: 2,
      obstacles: [{ minX: -1.2, maxX: 1.2, minZ: -5, maxZ: -4.6 }],
    });
    const clear = new PlotInteractionSystem({ farm, range: 2 });

    expect(clear.update(0, -5.2)?.id).toBe('plot-0-1');
    expect(blocked.update(0, -5.2)).toBeNull();
  });

  it('detects segment/box overlap', () => {
    const box = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };

    expect(segmentIntersectsBox(-2, 0, 2, 0, box)).toBe(true);
    expect(segmentIntersectsBox(-2, 3, 2, 3, box)).toBe(false);
    expect(segmentIntersectsBox(0, 0, 2, 2, box)).toBe(true);
  });
});
