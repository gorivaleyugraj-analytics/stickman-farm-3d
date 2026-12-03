import { clamp } from '../core/math.js';

const WALK_PHASE_SPEED = 5.5;
const WALK_PHASE_RANGE = 6;
const BLEND_DAMPING = 10;
const HIP_HEIGHT = 0.86;
const LEG_SWING_SCALE = 0.9;

/** Applies idle and walk poses to the stickman rig without allocating. */
export class StickmanAnimator {
  constructor(rig, { maxSpeed = 4.4 } = {}) {
    this.rig = rig;
    this.maxSpeed = maxSpeed;
    this.phase = 0;
    this.idleTime = 0;
    this.walkBlend = 0;
  }

  update(deltaSeconds, speed) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.1);
    const speedRatio = clamp(speed / this.maxSpeed, 0, 1);
    const targetBlend = speedRatio > 0.02 ? 1 : 0;

    this.walkBlend += (targetBlend - this.walkBlend) * (1 - Math.exp(-BLEND_DAMPING * dt));
    this.idleTime += dt;

    if (speedRatio > 0.02) {
      this.phase += dt * (WALK_PHASE_SPEED + speedRatio * WALK_PHASE_RANGE);
    }

    const blend = this.walkBlend;
    const idle = (1 - blend) * Math.sin(this.idleTime * 1.8);
    const swing = Math.sin(this.phase) * 0.72 * blend;
    const rig = this.rig;

    rig.leftArm.rotation.x = swing + idle * 0.04;
    rig.rightArm.rotation.x = -swing + idle * 0.04;

    rig.leftElbow.rotation.x = 0.08 + Math.max(0, -swing) * 0.32;
    rig.rightElbow.rotation.x = 0.08 + Math.max(0, swing) * 0.32;

    rig.leftLeg.rotation.x = -swing * LEG_SWING_SCALE;
    rig.rightLeg.rotation.x = swing * LEG_SWING_SCALE;

    rig.leftKnee.rotation.x = Math.max(0, -swing) * 0.95;
    rig.rightKnee.rotation.x = Math.max(0, swing) * 0.95;

    const legLift = HIP_HEIGHT * (1 - Math.cos(swing * LEG_SWING_SCALE));
    rig.model.position.y = -legLift;

    rig.body.position.y =
      Math.sin(this.phase * 2) * 0.026 * blend +
      Math.sin(this.idleTime * 2) * 0.012 * (1 - blend);
    rig.body.rotation.z = Math.sin(this.phase) * 0.035 * blend;
    rig.head.rotation.z = -rig.body.rotation.z * 0.45;
    rig.head.rotation.y = Math.sin(this.idleTime * 0.7) * 0.05 * (1 - blend);
  }
}
