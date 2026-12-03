/** Deterministic pseudo-random generator for repeatable procedural scenery. */
export function createSeededRandom(seed = 0x5f3759df) {
  let state = seed >>> 0;

  return function random() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
