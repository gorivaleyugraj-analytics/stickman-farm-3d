import { DAY_NIGHT_CONFIG } from './dayNightConfig.js';

const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const MINUTES_PER_DAY = HOURS_PER_DAY * MINUTES_PER_HOUR;

export function normalizeHour(hour) {
  const value = Number(hour);

  if (!Number.isFinite(value)) {
    return 0;
  }

  const normalized = value % HOURS_PER_DAY;

  return normalized < 0 ? normalized + HOURS_PER_DAY : normalized;
}

/** Returns the configured period containing the supplied hour. */
export function getPeriodAt(hour, config = DAY_NIGHT_CONFIG) {
  const value = normalizeHour(hour);

  for (const period of config.periods) {
    const start = period.startHour;
    const end = period.endHour;

    if (start === end) {
      continue;
    }

    if (start < end) {
      if (value >= start && value < end) {
        return period;
      }
    } else if (value >= start || value < end) {
      return period;
    }
  }

  return config.periods[config.periods.length - 1];
}

function lerp(from, to, t) {
  return from + (to - from) * t;
}

export function lerpColorHex(from, to, t) {
  const red = Math.round(lerp((from >> 16) & 0xff, (to >> 16) & 0xff, t));
  const green = Math.round(lerp((from >> 8) & 0xff, (to >> 8) & 0xff, t));
  const blue = Math.round(lerp(from & 0xff, to & 0xff, t));

  return (red << 16) | (green << 8) | blue;
}

function findLightingSegment(hour, keys) {
  for (let i = 0; i < keys.length - 1; i += 1) {
    if (hour >= keys[i].hour && hour <= keys[i + 1].hour) {
      return i;
    }
  }

  return keys.length - 2;
}

/**
 * Interpolates sky, fog and light values for an hour. Writes into `out` so the
 * game loop can call this every frame without allocating.
 */
export function getLightingAt(
  hour,
  config = DAY_NIGHT_CONFIG,
  out = {},
) {
  const value = normalizeHour(hour);
  const keys = config.lightingKeys;
  const index = findLightingSegment(value, keys);
  const from = keys[index];
  const to = keys[index + 1];
  const span = to.hour - from.hour;
  const t = span > 0 ? (value - from.hour) / span : 0;

  out.hour = value;
  out.skyTop = lerpColorHex(from.skyTop, to.skyTop, t);
  out.skyHorizon = lerpColorHex(from.skyHorizon, to.skyHorizon, t);
  out.fog = lerpColorHex(from.fog, to.fog, t);
  out.ambientSky = lerpColorHex(from.ambientSky, to.ambientSky, t);
  out.ambientGround = lerpColorHex(from.ambientGround, to.ambientGround, t);
  out.ambientIntensity = lerp(from.ambientIntensity, to.ambientIntensity, t);
  out.sunColor = lerpColorHex(from.sunColor, to.sunColor, t);
  out.sunIntensity = lerp(from.sunIntensity, to.sunIntensity, t);
  out.moonIntensity = lerp(from.moonIntensity, to.moonIntensity, t);
  out.starOpacity = lerp(from.starOpacity, to.starOpacity, t);
  out.firefly = lerp(from.firefly, to.firefly, t);
  out.windowGlow = lerp(from.windowGlow, to.windowGlow, t);
  out.cloud = lerpColorHex(from.cloud, to.cloud, t);

  const radius = config.celestialRadius;
  const daySpan = config.sunsetHour - config.sunriseHour;
  const theta = ((value - config.sunriseHour) / daySpan) * Math.PI;

  out.sunX = Math.cos(theta) * radius * 0.92;
  out.sunY = Math.sin(theta) * radius;
  out.sunZ = radius * 0.3;
  out.sunVisible = out.sunY > -1;

  const moonTheta = theta + Math.PI;
  out.moonX = Math.cos(moonTheta) * radius * 0.92;
  out.moonY = Math.sin(moonTheta) * radius;
  out.moonZ = radius * 0.3;
  out.moonVisible = out.moonY > -1;

  return out;
}

/** Advances a clock and returns a new hour/day pair. */
export function advanceTime(
  hour,
  day,
  deltaSeconds,
  config = DAY_NIGHT_CONFIG,
) {
  const seconds = Number(deltaSeconds);
  const elapsed = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const hours = (elapsed / config.dayLengthSeconds) * HOURS_PER_DAY;
  const total = normalizeHour(hour) + hours;
  const dayOffset = Math.floor(total / HOURS_PER_DAY);

  return {
    hour: total - dayOffset * HOURS_PER_DAY,
    day: day + dayOffset,
  };
}

export function formatClock(hour) {
  const value = normalizeHour(hour);
  const totalMinutes = Math.floor(value * MINUTES_PER_HOUR) % MINUTES_PER_DAY;
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const minutes = totalMinutes % MINUTES_PER_HOUR;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function validateConfig(config) {
  if (!config || !Array.isArray(config.periods) || config.periods.length === 0) {
    throw new Error('Day/night config requires at least one period.');
  }

  if (!Number.isFinite(config.dayLengthSeconds) || config.dayLengthSeconds <= 0) {
    throw new Error(
      `Invalid day length: ${config.dayLengthSeconds}`,
    );
  }

  if (
    !Number.isFinite(config.startHour) ||
    config.startHour < 0 ||
    config.startHour >= HOURS_PER_DAY
  ) {
    throw new Error(`Invalid start hour: ${config.startHour}`);
  }

  if (
    !Number.isFinite(config.sunriseHour) ||
    !Number.isFinite(config.sunsetHour) ||
    config.sunriseHour >= config.sunsetHour
  ) {
    throw new Error(
      `Invalid sun path: ${config.sunriseHour} to ${config.sunsetHour}`,
    );
  }

  if (
    !Number.isFinite(config.celestialRadius) ||
    config.celestialRadius <= 0
  ) {
    throw new Error(`Invalid celestial radius: ${config.celestialRadius}`);
  }

  if (!Array.isArray(config.lightingKeys) || config.lightingKeys.length < 2) {
    throw new Error('Day/night config requires at least two lighting keys.');
  }

  const first = config.lightingKeys[0];
  const last = config.lightingKeys[config.lightingKeys.length - 1];

  if (first.hour !== 0 || last.hour !== HOURS_PER_DAY) {
    throw new Error(`Lighting keys must span hour 0 to ${HOURS_PER_DAY}.`);
  }

  for (let i = 0; i < config.lightingKeys.length - 1; i += 1) {
    if (config.lightingKeys[i].hour >= config.lightingKeys[i + 1].hour) {
      throw new Error('Lighting keys must be sorted by hour.');
    }
  }
}

/**
 * Deterministic in-game clock and lighting state. Time advances only through
 * `update`, so crop growth and the day/night cycle share the same game clock.
 */
export class DayNightSystem {
  constructor({ config = DAY_NIGHT_CONFIG } = {}) {
    validateConfig(config);

    this.config = config;
    this.hour = normalizeHour(config.startHour);
    this.day = Math.max(1, Math.floor(config.startDay) || 1);
    this.period = getPeriodAt(this.hour, config);
    this.lighting = {};

    getLightingAt(this.hour, config, this.lighting);
  }

  update(deltaSeconds) {
    const seconds = Number(deltaSeconds);

    if (!Number.isFinite(seconds) || seconds <= 0) {
      return;
    }

    const hours = (seconds / this.config.dayLengthSeconds) * HOURS_PER_DAY;
    const total = this.hour + hours;
    const dayOffset = Math.floor(total / HOURS_PER_DAY);

    this.hour = total - dayOffset * HOURS_PER_DAY;
    this.day += dayOffset;
    this.period = getPeriodAt(this.hour, this.config);

    getLightingAt(this.hour, this.config, this.lighting);
  }

  setTime(hour, day = this.day) {
    this.hour = normalizeHour(hour);
    this.day = Math.max(1, Math.floor(day) || 1);
    this.period = getPeriodAt(this.hour, this.config);
    getLightingAt(this.hour, this.config, this.lighting);
  }

  getLighting() {
    return this.lighting;
  }

  getPeriod() {
    return this.period;
  }

  getClockLabel() {
    return formatClock(this.hour);
  }
}
