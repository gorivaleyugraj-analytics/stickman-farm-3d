/** Move a scalar toward a target without overshooting it. */
export function moveTowards(current, target, maxDelta) {
  const difference = target - current;

  if (Math.abs(difference) <= maxDelta) {
    return target;
  }

  return current + Math.sign(difference) * maxDelta;
}

/** Frame-rate independent angle damping along the shortest arc. */
export function dampAngle(current, target, damping, deltaSeconds) {
  const difference = Math.atan2(
    Math.sin(target - current),
    Math.cos(target - current),
  );
  const result = current + difference * (1 - Math.exp(-damping * deltaSeconds));

  return Math.atan2(Math.sin(result), Math.cos(result));
}
