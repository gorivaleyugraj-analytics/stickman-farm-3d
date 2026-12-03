import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { Stickman } from '../src/entities/Stickman.js';
import { StickmanAnimator } from '../src/entities/StickmanAnimator.js';
import { CHARACTER } from '../src/entities/characterConfig.js';

describe('Stickman model', () => {
  it('builds a complete animated rig from primitives', () => {
    const model = new Stickman();
    let meshes = 0;

    model.group.traverse((object) => {
      if (object.isMesh) {
        meshes += 1;
      }
    });

    expect(meshes).toBeGreaterThanOrEqual(20);
    expect(model.rig.head).toBeTruthy();
    expect(model.rig.leftArm).toBeTruthy();
    expect(model.rig.rightArm).toBeTruthy();
    expect(model.rig.leftElbow).toBeTruthy();
    expect(model.rig.rightElbow).toBeTruthy();
    expect(model.rig.leftLeg).toBeTruthy();
    expect(model.rig.rightLeg).toBeTruthy();
    expect(model.rig.leftKnee).toBeTruthy();
    expect(model.rig.rightKnee).toBeTruthy();

    model.group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model.group);
    const height = bounds.max.y - bounds.min.y;

    expect(height).toBeGreaterThan(1.7);
    expect(height).toBeLessThan(2.1);

    model.dispose();
  });

  it('animates without producing invalid transforms', () => {
    const model = new Stickman();
    const animator = new StickmanAnimator(model.rig, {
      maxSpeed: CHARACTER.maxSpeed,
    });

    for (let i = 0; i < 90; i += 1) {
      animator.update(1 / 60, i < 45 ? CHARACTER.maxSpeed : 0);
    }

    model.group.traverse((object) => {
      expect(Number.isFinite(object.position.x)).toBe(true);
      expect(Number.isFinite(object.rotation.x)).toBe(true);
    });

    model.dispose();
  });
});
