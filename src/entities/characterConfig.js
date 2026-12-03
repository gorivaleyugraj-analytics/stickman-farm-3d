import { FARM } from '../world/layout.js';

const PLAYER_INSET = 0.44;
const BARN_MARGIN = 0.34;

export const CHARACTER = Object.freeze({
  maxSpeed: 4.4,
  acceleration: 26,
  deceleration: 32,
  turnDamping: 15,
  cameraTargetHeight: 1.12,
});

export const PLAYER_SPAWN = Object.freeze({
  x: 0,
  z: 7.4,
  heading: Math.PI,
});

export const PLAY_BOUNDS = Object.freeze({
  minX: FARM.fence.minX + PLAYER_INSET,
  maxX: FARM.fence.maxX - PLAYER_INSET,
  minZ: FARM.fence.minZ + PLAYER_INSET,
  maxZ: FARM.fence.maxZ - PLAYER_INSET,
});

/** Expanded barn footprint: keeps the character outside the timber walls. */
export const BARN_OBSTACLE = Object.freeze({
  minX: FARM.barn.x - 2.85 - BARN_MARGIN,
  maxX: FARM.barn.x + 2.85 + BARN_MARGIN,
  minZ: FARM.barn.z - 2.25 - BARN_MARGIN,
  maxZ: FARM.barn.z + 2.25 + BARN_MARGIN,
});

export const CHARACTER_OBSTACLES = Object.freeze([BARN_OBSTACLE]);
