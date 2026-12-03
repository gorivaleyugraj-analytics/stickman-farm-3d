/** Layout data for the 4×4 farm plot grid. */
export const GRID_SIZE = 4;
export const PLOT_SIZE = 2.3;
export const PLOT_GAP = 0.7;
export const PLOT_PITCH = PLOT_SIZE + PLOT_GAP;

export const GRID_HALF = (GRID_SIZE * PLOT_SIZE + (GRID_SIZE - 1) * PLOT_GAP) / 2;

export const FARM = Object.freeze({
  barn: Object.freeze({ x: 0, z: -10 }),
  fence: Object.freeze({
    minX: -11.5,
    maxX: 11.5,
    minZ: -13,
    maxZ: 10.5,
    gateHalfWidth: 1.4,
  }),
  cameraTarget: Object.freeze({ x: 0, y: 0.9, z: -0.8 }),
});

/** The inner 2×2 plots start unlocked; the outer ring is locked. */
export function isUnlockedPlot(row, column) {
  return (row === 1 || row === 2) && (column === 1 || column === 2);
}

export function getPlotCenter(row, column) {
  const offset = (GRID_SIZE - 1) / 2;

  return {
    x: (column - offset) * PLOT_PITCH,
    z: (row - offset) * PLOT_PITCH,
  };
}

/** Stable plot metadata for world views and future farming systems. */
export function createPlotLayout() {
  const plots = [];

  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let column = 0; column < GRID_SIZE; column += 1) {
      const center = getPlotCenter(row, column);
      plots.push({
        id: `plot-${row}-${column}`,
        row,
        column,
        x: center.x,
        z: center.z,
        unlocked: isUnlockedPlot(row, column),
      });
    }
  }

  return plots;
}
