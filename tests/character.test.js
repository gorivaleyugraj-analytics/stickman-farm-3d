import { describe, expect, it } from 'vitest';

import {
  BARN_OBSTACLE,
  CHARACTER,
  PLAYER_SPAWN,
} from '../src/entities/characterConfig.js';
import { CharacterController } from '../src/entities/CharacterController.js';
import {
  PLOT_WALK_HEIGHT,
  getWalkableHeight,
} from '../src/entities/groundHeight.js';
import { dampAngle, moveTowards } from '../src/entities/movement.js';
import { getJoystickVector } from '../src/input/joystickMath.js';
import { getPathTopHeight } from '../src/world/paths.js';

function createController(overrides = {}) {
  return new CharacterController({
    spawn: { x: 0, z: 0, heading: 0 },
    bounds: { minX: -100, maxX: 100, minZ: -100, maxZ: 100 },
    obstacles: [],
    groundHeight: () => 0,
    ...overrides,
  });
}

function simulate(controller, input, seconds, cameraYaw = 0) {
  const step = 1 / 60;
  const iterations = Math.ceil(seconds / step);

  for (let i = 0; i < iterations; i += 1) {
    controller.update(step, input, cameraYaw);
  }

  return controller.state;
}

describe('movement helpers', () => {
  it('moves toward a target without overshooting', () => {
    expect(moveTowards(0, 10, 3)).toBe(3);
    expect(moveTowards(9, 10, 3)).toBe(10);
    expect(moveTowards(0, -10, 3)).toBe(-3);
  });

  it('damps angles along the shortest arc', () => {
    const result = dampAngle(3, -3, 100, 0.1);

    expect(Math.cos(result)).toBeLessThan(-0.98);
  });
});

describe('CharacterController', () => {
  it('accelerates instead of reaching full speed instantly', () => {
    const controller = createController();

    controller.update(1 / 60, { x: 0, y: 1 });

    expect(controller.state.speed).toBeGreaterThan(0);
    expect(controller.state.speed).toBeLessThan(CHARACTER.maxSpeed);
  });

  it('normalises diagonal movement to the maximum speed', () => {
    const controller = createController();
    const state = simulate(controller, { x: 1, y: 1 }, 5);

    expect(state.speed).toBeCloseTo(CHARACTER.maxSpeed, 4);
    expect(Math.abs(state.vx)).toBeCloseTo(Math.abs(state.vz), 4);
  });

  it('decelerates to a stop after input is released', () => {
    const controller = createController();
    simulate(controller, { x: 0, y: 1 }, 1);
    const state = simulate(controller, { x: 0, y: 0 }, 2);

    expect(state.speed).toBeLessThan(0.01);
    expect(state.moving).toBe(false);
  });

  it('turns toward the movement direction', () => {
    const controller = createController();
    simulate(controller, { x: 0, y: 1 }, 1);

    expect(Math.abs(Math.abs(controller.state.heading) - Math.PI)).toBeLessThan(0.02);

    const rightward = createController();
    simulate(rightward, { x: 1, y: 0 }, 1);

    expect(rightward.state.heading).toBeCloseTo(Math.PI / 2, 2);
  });

  it('moves relative to the camera yaw', () => {
    const controller = createController();
    const state = simulate(controller, { x: 0, y: 1 }, 1, Math.PI / 2);

    expect(state.vx).toBeLessThan(-1);
    expect(Math.abs(state.vz)).toBeLessThan(0.01);
  });

  it('stays inside the playable bounds', () => {
    const controller = createController({
      bounds: { minX: -1, maxX: 1, minZ: -1, maxZ: 1 },
    });
    const state = simulate(controller, { x: 1, y: 0 }, 3);

    expect(state.x).toBeLessThanOrEqual(1.0001);
    expect(state.x).toBeCloseTo(1, 3);
    expect(state.speed).toBe(0);
  });

  it('collides with the barn footprint', () => {
    const controller = new CharacterController({
      spawn: { x: 0, z: -5.5, heading: Math.PI },
    });
    const state = simulate(controller, { x: 0, y: 1 }, 3);

    expect(state.z).toBeGreaterThanOrEqual(BARN_OBSTACLE.maxZ - 0.001);
    expect(state.z).toBeLessThan(-5.5);
    expect(state.speed).toBe(0);
  });

  it('aligns the character to the supplied ground height', () => {
    const controller = createController({
      spawn: { x: 0, z: 0, heading: 0 },
      groundHeight: () => 2.5,
    });

    expect(controller.state.y).toBe(2.5);

    const state = simulate(controller, { x: 1, y: 0 }, 1);
    expect(state.y).toBeCloseTo(2.5, 5);
  });

  it('starts at the farm spawn point', () => {
    const controller = new CharacterController();

    expect(controller.state.x).toBe(PLAYER_SPAWN.x);
    expect(controller.state.z).toBe(PLAYER_SPAWN.z);
    expect(controller.state.heading).toBe(PLAYER_SPAWN.heading);
  });
});

describe('walkable ground height', () => {
  it('raises the character onto plot beds', () => {
    expect(getWalkableHeight(1.5, 1.5)).toBeCloseTo(PLOT_WALK_HEIGHT);
  });

  it('aligns the character to the dirt path surface', () => {
    const paths = [
      [0, 0],
      [0, 7.4],
      [-3, 0],
      [0, -3],
    ];

    for (const [x, z] of paths) {
      expect(getWalkableHeight(x, z)).toBeCloseTo(getPathTopHeight(x, z));
      expect(getWalkableHeight(x, z)).toBeGreaterThan(0.04);
    }
  });

  it('keeps open ground outside the paths on the terrain', () => {
    expect(getWalkableHeight(20, 0)).toBe(0);
  });
});

describe('joystick maths', () => {
  it('maps screen-up to forward movement', () => {
    const vector = getJoystickVector(0, -100, 50, 0.14);

    expect(vector.x).toBeCloseTo(0);
    expect(vector.y).toBeCloseTo(1);
    expect(vector.knobY).toBeCloseTo(-50);
  });

  it('applies a dead zone near the centre', () => {
    const vector = getJoystickVector(2, 0, 50, 0.14);

    expect(vector.x).toBe(0);
    expect(vector.y).toBe(0);
  });

  it('clamps diagonal travel to the joystick radius', () => {
    const vector = getJoystickVector(100, 100, 50, 0);

    expect(Math.hypot(vector.x, vector.y)).toBeCloseTo(1);
    expect(Math.hypot(vector.knobX, vector.knobY)).toBeCloseTo(50);
  });
});
