/**
 * Convert a pointer offset from the joystick centre into a clamped movement
 * vector and a visual knob offset. Screen-up maps to positive forward input.
 */
export function getJoystickVector(
  deltaX,
  deltaY,
  maxRadius,
  deadZone = 0.14,
) {
  if (!Number.isFinite(maxRadius) || maxRadius <= 0) {
    return { x: 0, y: 0, knobX: 0, knobY: 0 };
  }

  const distance = Math.hypot(deltaX, deltaY);

  if (distance === 0) {
    return { x: 0, y: 0, knobX: 0, knobY: 0 };
  }

  const directionX = deltaX / distance;
  const directionY = deltaY / distance;
  const limitedDistance = Math.min(distance, maxRadius);
  const travel = limitedDistance / maxRadius;
  const safeDeadZone = Math.min(Math.max(deadZone, 0), 0.9);
  const magnitude = travel <= safeDeadZone
    ? 0
    : Math.min(1, (travel - safeDeadZone) / (1 - safeDeadZone));

  return {
    x: magnitude === 0 ? 0 : directionX * magnitude,
    y: magnitude === 0 ? 0 : -directionY * magnitude,
    knobX: directionX * limitedDistance,
    knobY: directionY * limitedDistance,
  };
}
