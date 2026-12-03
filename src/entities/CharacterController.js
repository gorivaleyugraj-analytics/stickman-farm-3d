import { clamp } from '../core/math.js';
import {
  CHARACTER,
  CHARACTER_OBSTACLES,
  PLAY_BOUNDS,
  PLAYER_SPAWN,
} from './characterConfig.js';
import { getWalkableHeight } from './groundHeight.js';
import { dampAngle, moveTowards } from './movement.js';

/**
 * Pure kinematic character controller. It owns no Three.js objects, which
 * keeps movement, collision and ground alignment unit-testable in Node.
 */
export class CharacterController {
  constructor({
    spawn = PLAYER_SPAWN,
    bounds = PLAY_BOUNDS,
    obstacles = CHARACTER_OBSTACLES,
    groundHeight = getWalkableHeight,
  } = {}) {
    this.bounds = bounds;
    this.obstacles = obstacles;
    this.groundHeight = groundHeight;
    this.spawn = spawn;

    this.state = {
      x: spawn.x,
      z: spawn.z,
      y: groundHeight(spawn.x, spawn.z),
      vx: 0,
      vz: 0,
      heading: spawn.heading ?? Math.PI,
      speed: 0,
      moving: false,
    };
  }

  /** Restores a saved pose, clamping it to the playable area. */
  restore(pose = {}) {
    let x = Number.isFinite(pose?.x)
      ? clamp(pose.x, this.bounds.minX, this.bounds.maxX)
      : this.spawn.x;
    let z = Number.isFinite(pose?.z)
      ? clamp(pose.z, this.bounds.minZ, this.bounds.maxZ)
      : this.spawn.z;

    if (this.isBlocked(x, z)) {
      x = this.spawn.x;
      z = this.spawn.z;
    }

    const heading = Number.isFinite(pose?.heading)
      ? pose.heading
      : this.spawn.heading ?? Math.PI;

    this.state.x = x;
    this.state.z = z;
    this.state.y = this.groundHeight(x, z);
    this.state.vx = 0;
    this.state.vz = 0;
    this.state.heading = heading;
    this.state.speed = 0;
    this.state.moving = false;

    return this.state;
  }

  /** Returns the character to its configured spawn point. */
  reset() {
    return this.restore(this.spawn);
  }

  update(deltaSeconds, input, cameraYaw = 0) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.1);
    const state = this.state;

    let inputX = Number(input?.x) || 0;
    let inputY = Number(input?.y) || 0;
    let magnitude = Math.hypot(inputX, inputY);

    if (magnitude > 1) {
      inputX /= magnitude;
      inputY /= magnitude;
      magnitude = 1;
    }

    const cosYaw = Math.cos(cameraYaw);
    const sinYaw = Math.sin(cameraYaw);
    const directionX = cosYaw * inputX - sinYaw * inputY;
    const directionZ = -sinYaw * inputX - cosYaw * inputY;

    const targetVx = directionX * CHARACTER.maxSpeed * magnitude;
    const targetVz = directionZ * CHARACTER.maxSpeed * magnitude;
    const rate = magnitude > 0.01
      ? CHARACTER.acceleration
      : CHARACTER.deceleration;
    const maxVelocityChange = rate * dt;

    state.vx = moveTowards(state.vx, targetVx, maxVelocityChange);
    state.vz = moveTowards(state.vz, targetVz, maxVelocityChange);

    const nextX = state.x + state.vx * dt;
    const proposedX = clamp(nextX, this.bounds.minX, this.bounds.maxX);
    const blockedX = this.isBlocked(proposedX, state.z);

    if (proposedX !== nextX || blockedX) {
      state.vx = 0;
    }

    if (!blockedX) {
      state.x = proposedX;
    }

    const nextZ = state.z + state.vz * dt;
    const proposedZ = clamp(nextZ, this.bounds.minZ, this.bounds.maxZ);
    const blockedZ = this.isBlocked(state.x, proposedZ);

    if (proposedZ !== nextZ || blockedZ) {
      state.vz = 0;
    }

    if (!blockedZ) {
      state.z = proposedZ;
    }

    state.speed = Math.hypot(state.vx, state.vz);

    if (state.speed < 0.001) {
      state.vx = 0;
      state.vz = 0;
      state.speed = 0;
    }

    if (state.speed > 0.08) {
      const desiredHeading = Math.atan2(state.vx, state.vz);
      state.heading = dampAngle(
        state.heading,
        desiredHeading,
        CHARACTER.turnDamping,
        dt,
      );
    }

    const targetY = this.groundHeight(state.x, state.z);
    state.y += (targetY - state.y) * (1 - Math.exp(-18 * dt));
    state.moving = state.speed > 0.05;

    return state;
  }

  isBlocked(x, z) {
    for (let i = 0; i < this.obstacles.length; i += 1) {
      const obstacle = this.obstacles[i];

      if (
        x > obstacle.minX &&
        x < obstacle.maxX &&
        z > obstacle.minZ &&
        z < obstacle.maxZ
      ) {
        return true;
      }
    }

    return false;
  }
}
