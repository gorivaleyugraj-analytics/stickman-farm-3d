import { describe, expect, it, vi } from 'vitest';

import { FarmSystem } from '../src/farming/FarmSystem.js';
import { COLORS, flatMaterial } from '../src/world/materials.js';
import { Plots } from '../src/world/Plots.js';

function watchDispose(target) {
  const spy = vi.fn();
  target.addEventListener('dispose', spy);

  return {
    spy,
    stop: () => target.removeEventListener('dispose', spy),
  };
}

function createPlotsWithAllUnlocked() {
  const farm = new FarmSystem();
  const plots = new Plots({ farm });

  for (const plot of farm.getPlots()) {
    plot.unlocked = true;
  }

  plots.refreshLayout();

  return { farm, plots };
}

function lockAllPlots(farm) {
  for (const plot of farm.getPlots()) {
    plot.unlocked = false;
  }
}

describe('plot tile resource ownership', () => {
  it('does not dispose shared tuft or furrow materials when tiles are removed', () => {
    const { farm, plots } = createPlotsWithAllUnlocked();

    const tuftMaterial = flatMaterial(0xffffff);
    const furrowMaterial = flatMaterial(COLORS.furrow);
    const tuft = watchDispose(tuftMaterial);
    const furrow = watchDispose(furrowMaterial);

    try {
      expect(plots.tiles.size).toBe(16);

      lockAllPlots(farm);
      plots.refreshLayout();

      expect(plots.tiles.size).toBe(0);
      expect(tuft.spy).not.toHaveBeenCalled();
      expect(furrow.spy).not.toHaveBeenCalled();

      // The cache still returns the same usable material objects.
      expect(flatMaterial(0xffffff)).toBe(tuftMaterial);
      expect(flatMaterial(COLORS.furrow)).toBe(furrowMaterial);
      expect(tuftMaterial.color.getHex()).toBe(0xffffff);
      expect(furrowMaterial.color.getHex()).toBe(COLORS.furrow);
    } finally {
      tuft.stop();
      furrow.stop();
    }
  });

  it('still disposes the per-tile soil material but not shared geometry', () => {
    const { farm, plots } = createPlotsWithAllUnlocked();
    const [tile] = plots.tiles.values();

    const soil = watchDispose(tile.material);
    const tuftGeometry = watchDispose(tile.tufts.geometry);
    const furrowGeometry = watchDispose(tile.furrows.geometry);

    try {
      lockAllPlots(farm);
      plots.refreshLayout();

      expect(soil.spy).toHaveBeenCalledTimes(1);
      expect(tuftGeometry.spy).not.toHaveBeenCalled();
      expect(furrowGeometry.spy).not.toHaveBeenCalled();
    } finally {
      soil.stop();
      tuftGeometry.stop();
      furrowGeometry.stop();
    }
  });
});
