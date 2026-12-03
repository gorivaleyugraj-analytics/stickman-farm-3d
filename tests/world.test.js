import { describe, expect, it } from 'vitest';

import {
  MAX_DISTANCE,
  MAX_PITCH,
  MIN_DISTANCE,
  MIN_PITCH,
  clampDistance,
  clampPitch,
  getDefaultDistance,
} from '../src/camera/cameraMath.js';
import {
  GRID_SIZE,
  PLOT_PITCH,
  createPlotLayout,
  isUnlockedPlot,
} from '../src/world/layout.js';
import { getTerrainHeight } from '../src/world/terrainHeight.js';

describe('farm plot layout', () => {
  const plots = createPlotLayout();

  it('creates a 4×4 grid of unique plots', () => {
    expect(plots).toHaveLength(GRID_SIZE * GRID_SIZE);
    expect(new Set(plots.map((plot) => plot.id)).size).toBe(plots.length);
  });

  it('unlocks only the inner 2×2 plots', () => {
    const unlocked = plots.filter((plot) => plot.unlocked);

    expect(unlocked).toHaveLength(4);
    expect(unlocked.every((plot) => isUnlockedPlot(plot.row, plot.column))).toBe(true);
    expect(
      unlocked.every(
        (plot) =>
          (plot.row === 1 || plot.row === 2) &&
          (plot.column === 1 || plot.column === 2),
      ),
    ).toBe(true);
  });

  it('spaces neighbouring plot centres by the plot pitch', () => {
    const first = plots.find((plot) => plot.row === 0 && plot.column === 0);
    const nextColumn = plots.find((plot) => plot.row === 0 && plot.column === 1);
    const nextRow = plots.find((plot) => plot.row === 1 && plot.column === 0);

    expect(nextColumn.x - first.x).toBeCloseTo(PLOT_PITCH);
    expect(nextRow.z - first.z).toBeCloseTo(PLOT_PITCH);
  });
});

describe('camera limits', () => {
  it('keeps portrait screens slightly further back', () => {
    expect(getDefaultDistance(0.5)).toBeGreaterThan(getDefaultDistance(1.6));
  });

  it('clamps zoom distance', () => {
    expect(clampDistance(1)).toBe(MIN_DISTANCE);
    expect(clampDistance(100)).toBe(MAX_DISTANCE);
    expect(clampDistance(20)).toBe(20);
  });

  it('clamps orbit pitch', () => {
    expect(clampPitch(-1)).toBe(MIN_PITCH);
    expect(clampPitch(2)).toBe(MAX_PITCH);
  });
});

describe('terrain height', () => {
  it('keeps the farm area flat', () => {
    expect(getTerrainHeight(0, 0)).toBe(0);
    expect(getTerrainHeight(10, 8)).toBe(0);
  });

  it('raises the distant edges into hills', () => {
    expect(getTerrainHeight(45, 0)).toBeGreaterThan(0);
  });
});
