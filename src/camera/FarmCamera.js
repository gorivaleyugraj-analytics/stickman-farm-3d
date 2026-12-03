import * as THREE from 'three';

import { FARM } from '../world/layout.js';
import { clampDistance, clampPitch, getDefaultDistance } from './cameraMath.js';

const YAW_SENSITIVITY = 0.005;
const PITCH_SENSITIVITY = 0.004;
const ZOOM_SENSITIVITY = 0.0015;
const POSITION_DAMPING = 8;
const TARGET_DAMPING = 6;

/**
 * Third-person orbit camera. The target can later follow the stickman while
 * keeping the farm composition, zoom limits and touch gestures intact.
 */
export class FarmCamera {
  constructor(camera, domElement, target = FARM.cameraTarget) {
    this.camera = camera;
    this.domElement = domElement;
    this.aspect = camera.aspect;

    this.desiredYaw = 0;
    this.desiredPitch = 0.9;
    this.desiredDistance = getDefaultDistance(this.aspect);
    this.desiredTarget = new THREE.Vector3(target.x, target.y, target.z);

    this.yaw = this.desiredYaw;
    this.pitch = this.desiredPitch;
    this.distance = this.desiredDistance;
    this.target = this.desiredTarget.clone();

    this.userAdjustedZoom = false;
    this.pointers = new Map();

    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onLostPointerCapture = this.onLostPointerCapture.bind(this);
    this.onWheel = this.onWheel.bind(this);
    this.onContextMenu = this.onContextMenu.bind(this);

    domElement.addEventListener('pointerdown', this.onPointerDown);
    domElement.addEventListener('pointermove', this.onPointerMove);
    domElement.addEventListener('pointerup', this.onPointerUp);
    domElement.addEventListener('pointercancel', this.onPointerUp);
    domElement.addEventListener('lostpointercapture', this.onLostPointerCapture);
    domElement.addEventListener('wheel', this.onWheel, { passive: false });
    domElement.addEventListener('contextmenu', this.onContextMenu);

    this.update(1);
  }

  setAspect(aspect) {
    this.aspect = aspect;

    if (!this.userAdjustedZoom) {
      this.desiredDistance = getDefaultDistance(aspect);
    }
  }

  setTarget(x, y, z) {
    this.desiredTarget.set(x, y, z);
  }

  /** Restores saved orbit settings and clamps them to the supported range. */
  restore(state = {}) {
    const yaw = Number.isFinite(state?.yaw) ? state.yaw : 0;
    const pitch = clampPitch(
      Number.isFinite(state?.pitch) ? state.pitch : 0.9,
    );
    const distance = clampDistance(
      Number.isFinite(state?.distance)
        ? state.distance
        : getDefaultDistance(this.aspect),
    );

    this.desiredYaw = yaw;
    this.desiredPitch = pitch;
    this.desiredDistance = distance;
    this.userAdjustedZoom = Boolean(state?.userAdjustedZoom);

    this.yaw = yaw;
    this.pitch = pitch;
    this.distance = distance;

    return this;
  }

  /** Returns the camera to its default orbit. */
  reset() {
    return this.restore({
      yaw: 0,
      pitch: 0.9,
      distance: getDefaultDistance(this.aspect),
      userAdjustedZoom: false,
    });
  }

  /** Places the camera immediately, without damping, at a new target. */
  snapTarget(x, y, z) {
    this.desiredTarget.set(x, y, z);
    this.target.set(x, y, z);
    this.yaw = this.desiredYaw;
    this.pitch = this.desiredPitch;
    this.distance = this.desiredDistance;
    this.placeCamera();
  }

  onPointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }

    this.domElement.setPointerCapture?.(event.pointerId);
    this.domElement.classList.add('is-dragging');
    this.pointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
  }

  onPointerMove(event) {
    const previous = this.pointers.get(event.pointerId);

    if (!previous) {
      return;
    }

    this.pointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (this.pointers.size === 1) {
      const dx = event.clientX - previous.x;
      const dy = event.clientY - previous.y;

      this.desiredYaw -= dx * YAW_SENSITIVITY;
      this.desiredPitch = clampPitch(this.desiredPitch + dy * PITCH_SENSITIVITY);
      return;
    }

    if (this.pointers.size === 2) {
      const [first, second] = [...this.pointers.values()];
      const distance = Math.hypot(first.x - second.x, first.y - second.y);

      if (this.previousPinchDistance > 0 && distance > 0) {
        this.desiredDistance = clampDistance(
          this.desiredDistance * (this.previousPinchDistance / distance),
        );
        this.userAdjustedZoom = true;
      }

      this.previousPinchDistance = distance;
    }
  }

  /** Drops a pointer and restores the idle drag state when none remain. */
  resetPointer(pointerId) {
    this.pointers.delete(pointerId);
    this.previousPinchDistance = 0;

    if (this.pointers.size === 0) {
      this.domElement.classList.remove('is-dragging');
    }
  }

  onPointerUp(event) {
    this.resetPointer(event.pointerId);

    if (this.domElement.hasPointerCapture?.(event.pointerId)) {
      this.domElement.releasePointerCapture(event.pointerId);
    }
  }

  onLostPointerCapture(event) {
    // Capture can be lost without pointerup/pointercancel (for example when
    // the browser interrupts a gesture). Drop the pointer so a later move is
    // never interpreted as part of the old drag or pinch.
    this.resetPointer(event.pointerId);
  }

  onWheel(event) {
    event.preventDefault();
    this.desiredDistance = clampDistance(
      this.desiredDistance * Math.exp(event.deltaY * ZOOM_SENSITIVITY),
    );
    this.userAdjustedZoom = true;
  }

  onContextMenu(event) {
    event.preventDefault();
  }

  update(deltaSeconds) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.1);
    const positionBlend = 1 - Math.exp(-POSITION_DAMPING * dt);
    const targetBlend = 1 - Math.exp(-TARGET_DAMPING * dt);

    this.yaw += (this.desiredYaw - this.yaw) * positionBlend;
    this.pitch += (this.desiredPitch - this.pitch) * positionBlend;
    this.distance += (this.desiredDistance - this.distance) * positionBlend;
    this.target.lerp(this.desiredTarget, targetBlend);

    this.placeCamera();
  }

  placeCamera() {
    const horizontalDistance = Math.cos(this.pitch) * this.distance;

    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * horizontalDistance,
      this.target.y + Math.sin(this.pitch) * this.distance,
      this.target.z + Math.cos(this.yaw) * horizontalDistance,
    );
    this.camera.lookAt(this.target);
  }

  dispose() {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('pointercancel', this.onPointerUp);
    this.domElement.removeEventListener(
      'lostpointercapture',
      this.onLostPointerCapture,
    );
    this.domElement.removeEventListener('wheel', this.onWheel);
    this.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.domElement.classList.remove('is-dragging');
    this.pointers.clear();
  }
}
