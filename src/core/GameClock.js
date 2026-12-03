/**
 * Small game clock used by gameplay systems. It clamps large frame gaps (for
 * example after a tab has been in the background) and exposes accumulated
 * game time so growth is independent of the rendering frame rate.
 */
export class GameClock {
  constructor({ maxDelta = 0.1 } = {}) {
    this.maxDelta = maxDelta;
    this.elapsed = 0;
    this.delta = 0;
  }

  update(deltaSeconds) {
    const value = Number(deltaSeconds);
    const dt = Number.isFinite(value)
      ? Math.min(Math.max(value, 0), this.maxDelta)
      : 0;

    this.delta = dt;
    this.elapsed += dt;
    return dt;
  }

  reset() {
    this.elapsed = 0;
    this.delta = 0;
  }
}
