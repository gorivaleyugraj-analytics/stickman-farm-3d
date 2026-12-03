import { DAY_NIGHT_CONFIG } from '../daynight/dayNightConfig.js';
import { ITEM_DEFINITIONS } from '../economy/items.js';
import { PLAYER_SPAWN } from '../entities/characterConfig.js';
import { WHEAT } from '../farming/wheat.js';
import { createPlotLayout } from '../world/layout.js';

export const SAVE_VERSION = 1;
export const SAVE_KEY = 'stickman-farm-3d:save';

const PLOT_STATES = new Set([
  'locked',
  'grass',
  'ploughed',
  'planted',
  'growing',
  'ready',
]);

const PROGRESS_EPSILON = 0.002;

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeInteger(value) {
  return Number.isInteger(value) && value >= 0;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round(Number(value) * factor) / factor;
}

/**
 * Truncates instead of rounding so a saved growth value can never cross a
 * stage or harvest boundary and contradict the plot's saved state.
 */
function floorTo(value, digits) {
  const factor = 10 ** digits;
  return Math.floor(Number(value) * factor) / factor;
}

function failure(reason, message, errors = []) {
  return { ok: false, reason, message, errors };
}

function isJsonValue(value, depth = 0) {
  if (depth > 8) {
    return false;
  }

  if (value === null) {
    return true;
  }

  const type = typeof value;

  if (type === 'string' || type === 'boolean') {
    return true;
  }

  if (type === 'number') {
    return Number.isFinite(value);
  }

  if (Array.isArray(value)) {
    return value.every((entry) => isJsonValue(entry, depth + 1));
  }

  if (isPlainObject(value)) {
    return Object.values(value).every((entry) => isJsonValue(entry, depth + 1));
  }

  return false;
}

function deriveCropState(growthSeconds) {
  const progress = clamp(growthSeconds / WHEAT.growthDurationSeconds, 0, 1);
  let stageIndex = 0;

  for (let i = 0; i < WHEAT.stages.length; i += 1) {
    if (progress >= WHEAT.stages[i].minProgress) {
      stageIndex = i;
    }
  }

  const ready = progress >= WHEAT.harvestReadyProgress;

  return {
    progress,
    stageIndex,
    ready,
    state: ready ? 'ready' : stageIndex > 0 ? 'growing' : 'planted',
  };
}

function validateCrop(crop, errors, label) {
  if (crop === null) {
    return null;
  }

  if (!isPlainObject(crop)) {
    errors.push(`${label}: crop must be an object or null.`);
    return null;
  }

  if (crop.cropId !== WHEAT.id) {
    errors.push(`${label}: unknown crop "${crop.cropId}".`);
    return null;
  }

  if (
    !isFiniteNumber(crop.growthSeconds) ||
    crop.growthSeconds < 0 ||
    crop.growthSeconds > WHEAT.growthDurationSeconds
  ) {
    errors.push(`${label}: crop growth is outside the valid range.`);
    return null;
  }

  return {
    cropId: crop.cropId,
    growthSeconds: crop.growthSeconds,
  };
}

function validatePlot(entry, expected, errors) {
  const label = `Plot ${expected.id}`;

  if (!isPlainObject(entry)) {
    errors.push(`${label}: plot entry must be an object.`);
    return null;
  }

  if (typeof entry.unlocked !== 'boolean') {
    errors.push(`${label}: unlocked must be a boolean.`);
  }

  if (!PLOT_STATES.has(entry.state)) {
    errors.push(`${label}: invalid plot state "${entry.state}".`);
  }

  if (
    !isFiniteNumber(entry.moisture) ||
    entry.moisture < 0 ||
    entry.moisture > 1
  ) {
    errors.push(`${label}: moisture must be between 0 and 1.`);
  }

  const crop = validateCrop(entry.crop, errors, label);
  const unlocked = entry.unlocked;
  const state = entry.state;
  const moisture = isFiniteNumber(entry.moisture) ? entry.moisture : 0;
  let stageIndex = 0;
  let growthProgress = 0;

  if (unlocked === false) {
    if (state !== 'locked') {
      errors.push(`${label}: a locked plot must have state "locked".`);
    }

    if (crop !== null) {
      errors.push(`${label}: a locked plot cannot contain a crop.`);
    }

    if (Math.abs(moisture) > 1e-6) {
      errors.push(`${label}: a locked plot cannot have moisture.`);
    }
  } else if (unlocked === true) {
    if (state === 'locked') {
      errors.push(`${label}: an unlocked plot cannot have state "locked".`);
    }

    if (state === 'grass' || state === 'ploughed') {
      if (crop !== null) {
        errors.push(`${label}: a ${state} plot cannot contain a crop.`);
      }
    } else if (
      state === 'planted' ||
      state === 'growing' ||
      state === 'ready'
    ) {
      if (crop === null) {
        errors.push(`${label}: a ${state} plot must contain a crop.`);
      }
    }

    if (crop) {
      const derived = deriveCropState(crop.growthSeconds);
      stageIndex = derived.stageIndex;
      growthProgress = derived.progress;

      if (state !== derived.state) {
        errors.push(
          `${label}: state "${state}" does not match the crop's growth stage "${derived.state}".`,
        );
      }
    }
  }

  if (entry.stageIndex !== undefined) {
    if (!Number.isInteger(entry.stageIndex) || entry.stageIndex < 0) {
      errors.push(`${label}: stageIndex must be a non-negative integer.`);
    } else if (entry.stageIndex !== stageIndex) {
      errors.push(`${label}: stageIndex does not match crop growth.`);
    }
  }

  if (entry.growthProgress !== undefined) {
    if (
      !isFiniteNumber(entry.growthProgress) ||
      entry.growthProgress < 0 ||
      entry.growthProgress > 1
    ) {
      errors.push(`${label}: growthProgress must be between 0 and 1.`);
    } else if (Math.abs(entry.growthProgress - growthProgress) > PROGRESS_EPSILON) {
      errors.push(`${label}: growthProgress does not match crop growth.`);
    }
  }

  if (
    entry.dryNotified !== undefined &&
    typeof entry.dryNotified !== 'boolean'
  ) {
    errors.push(`${label}: dryNotified must be a boolean.`);
  }

  return {
    id: expected.id,
    unlocked: Boolean(unlocked),
    state,
    moisture,
    crop,
    stageIndex,
    growthProgress: round(growthProgress, 4),
    dryNotified: Boolean(entry.dryNotified),
  };
}

function validateFarm(farm, errors) {
  if (!isPlainObject(farm) || !Array.isArray(farm.plots)) {
    errors.push('farm.plots must be an array.');
    return { plots: [] };
  }

  const expectedPlots = createPlotLayout();
  const expectedById = new Map(
    expectedPlots.map((plot) => [plot.id, plot]),
  );

  if (farm.plots.length !== expectedPlots.length) {
    errors.push(
      `farm.plots must contain exactly ${expectedPlots.length} plots.`,
    );
  }

  const seen = new Set();
  const plots = [];

  for (const entry of farm.plots) {
    if (!isPlainObject(entry) || typeof entry.id !== 'string') {
      errors.push('Every farm plot needs a string id.');
      continue;
    }

    const expected = expectedById.get(entry.id);

    if (!expected) {
      errors.push(`Unknown plot id "${entry.id}".`);
      continue;
    }

    if (seen.has(entry.id)) {
      errors.push(`Duplicate plot id "${entry.id}".`);
      continue;
    }

    seen.add(entry.id);
    const plot = validatePlot(entry, expected, errors);

    if (plot) {
      plots.push(plot);
    }
  }

  for (const expected of expectedPlots) {
    if (!seen.has(expected.id)) {
      errors.push(`Missing plot "${expected.id}".`);
    }
  }

  return { plots };
}

function validateInventory(inventory, errors) {
  if (!isPlainObject(inventory)) {
    errors.push('inventory must be an object.');
    return {};
  }

  const quantities = {};

  for (const key of Object.keys(inventory)) {
    if (!Object.prototype.hasOwnProperty.call(ITEM_DEFINITIONS, key)) {
      errors.push(`Unknown inventory item "${key}".`);
    }
  }

  for (const itemId of Object.keys(ITEM_DEFINITIONS)) {
    const quantity = inventory[itemId] === undefined ? 0 : inventory[itemId];

    if (!isNonNegativeInteger(quantity)) {
      errors.push(`Inventory "${itemId}" must be a non-negative whole number.`);
      continue;
    }

    quantities[itemId] = quantity;
  }

  return quantities;
}

function validateEconomy(economy, errors) {
  if (!isPlainObject(economy)) {
    errors.push('economy must be an object.');
    return { coins: 0 };
  }

  if (!isNonNegativeInteger(economy.coins)) {
    errors.push('economy.coins must be a non-negative whole number.');
    return { coins: 0 };
  }

  return { coins: economy.coins };
}

function validateWorldTime(worldTime, errors) {
  if (worldTime === undefined || worldTime === null) {
    return {
      day: DAY_NIGHT_CONFIG.startDay,
      hour: DAY_NIGHT_CONFIG.startHour,
    };
  }

  if (!isPlainObject(worldTime)) {
    errors.push('worldTime must be an object.');
    return {
      day: DAY_NIGHT_CONFIG.startDay,
      hour: DAY_NIGHT_CONFIG.startHour,
    };
  }

  if (!Number.isInteger(worldTime.day) || worldTime.day < 1) {
    errors.push('worldTime.day must be a whole number of at least 1.');
  }

  if (
    !isFiniteNumber(worldTime.hour) ||
    worldTime.hour < 0 ||
    worldTime.hour >= 24
  ) {
    errors.push('worldTime.hour must be between 0 (inclusive) and 24.');
  }

  return {
    day: Number.isInteger(worldTime.day) && worldTime.day >= 1
      ? worldTime.day
      : DAY_NIGHT_CONFIG.startDay,
    hour: isFiniteNumber(worldTime.hour) ? worldTime.hour : DAY_NIGHT_CONFIG.startHour,
  };
}

function validatePlayer(player, errors) {
  const fallbackCamera = {
    yaw: 0,
    pitch: 0.9,
    distance: 16.5,
    userAdjustedZoom: false,
  };

  if (player === undefined || player === null) {
    return {
      x: PLAYER_SPAWN.x,
      z: PLAYER_SPAWN.z,
      heading: PLAYER_SPAWN.heading,
      camera: fallbackCamera,
    };
  }

  if (!isPlainObject(player)) {
    errors.push('player must be an object.');
    return {
      x: PLAYER_SPAWN.x,
      z: PLAYER_SPAWN.z,
      heading: PLAYER_SPAWN.heading,
      camera: fallbackCamera,
    };
  }

  for (const field of ['x', 'z', 'heading']) {
    if (player[field] !== undefined && !isFiniteNumber(player[field])) {
      errors.push(`player.${field} must be a finite number.`);
    }
  }

  let camera = fallbackCamera;

  if (player.camera !== undefined && player.camera !== null) {
    if (!isPlainObject(player.camera)) {
      errors.push('player.camera must be an object.');
    } else {
      const source = player.camera;

      for (const field of ['yaw', 'pitch', 'distance']) {
        if (source[field] !== undefined && !isFiniteNumber(source[field])) {
          errors.push(`player.camera.${field} must be a finite number.`);
        }
      }

      if (
        source.userAdjustedZoom !== undefined &&
        typeof source.userAdjustedZoom !== 'boolean'
      ) {
        errors.push('player.camera.userAdjustedZoom must be a boolean.');
      }

      camera = {
        yaw: isFiniteNumber(source.yaw) ? source.yaw : 0,
        pitch: isFiniteNumber(source.pitch) ? source.pitch : 0.9,
        distance: isFiniteNumber(source.distance) && source.distance > 0
          ? source.distance
          : 16.5,
        userAdjustedZoom: Boolean(source.userAdjustedZoom),
      };
    }
  }

  return {
    x: isFiniteNumber(player.x) ? player.x : PLAYER_SPAWN.x,
    z: isFiniteNumber(player.z) ? player.z : PLAYER_SPAWN.z,
    heading: isFiniteNumber(player.heading)
      ? player.heading
      : PLAYER_SPAWN.heading,
    camera,
  };
}

function validateSettings(settings, errors) {
  if (settings === undefined || settings === null) {
    return {};
  }

  if (!isPlainObject(settings) || !isJsonValue(settings)) {
    errors.push('settings must contain plain JSON-compatible values.');
    return {};
  }

  return JSON.parse(JSON.stringify(settings));
}

/**
 * Validates and normalizes a save document. The returned `data` is a fresh,
 * plain object with safe defaults for optional sections; the input is never
 * mutated. Unknown plot ids, impossible crop states and negative quantities
 * are rejected instead of being silently repaired.
 */
export function validateSaveData(data) {
  if (!isPlainObject(data)) {
    return failure('invalid', 'Save data must be an object.', [
      'Root value must be an object.',
    ]);
  }

  if (data.version !== SAVE_VERSION) {
    const reason = Number.isInteger(data.version) && data.version > SAVE_VERSION
      ? 'future'
      : 'version';

    return failure(
      reason,
      reason === 'future'
        ? `This save uses unsupported version ${data.version}.`
        : `This save version (${data.version}) is not supported.`,
      [`Expected version ${SAVE_VERSION}, received ${data.version}.`],
    );
  }

  const errors = [];
  const player = validatePlayer(data.player, errors);
  const farm = validateFarm(data.farm, errors);
  const inventory = validateInventory(data.inventory, errors);
  const economy = validateEconomy(data.economy, errors);
  const worldTime = validateWorldTime(data.worldTime, errors);
  const settings = validateSettings(data.settings, errors);

  if (data.savedAt !== undefined && data.savedAt !== null && typeof data.savedAt !== 'string') {
    errors.push('savedAt must be an ISO date string or null.');
  }

  if (errors.length > 0) {
    return failure('invalid', 'The save data is invalid.', errors);
  }

  return {
    ok: true,
    reason: null,
    errors: [],
    data: {
      version: SAVE_VERSION,
      savedAt: typeof data.savedAt === 'string' ? data.savedAt : null,
      player,
      farm,
      inventory,
      economy,
      worldTime,
      settings,
    },
  };
}

function migrateV0ToV1(data) {
  return {
    ...data,
    version: 1,
    savedAt: typeof data.savedAt === 'string' ? data.savedAt : null,
    settings: isPlainObject(data.settings) ? data.settings : {},
  };
}

const MIGRATIONS = Object.freeze({
  0: migrateV0ToV1,
});

/** Applies registered migrations until the document reaches SAVE_VERSION. */
export function migrateSave(data) {
  if (!isPlainObject(data)) {
    return failure('invalid', 'Save data must be an object.');
  }

  let current = data;
  let version = data.version === undefined ? 0 : data.version;

  if (!Number.isInteger(version) || version < 0) {
    return failure('invalid', 'The save version is missing or invalid.');
  }

  if (version > SAVE_VERSION) {
    return failure(
      'future',
      `This save uses unsupported version ${version}.`,
    );
  }

  while (version < SAVE_VERSION) {
    const migration = MIGRATIONS[version];

    if (!migration) {
      return failure(
        'invalid',
        `No migration is available from save version ${version}.`,
      );
    }

    const next = migration(current);

    if (!isPlainObject(next) || !Number.isInteger(next.version) || next.version <= version) {
      return failure(
        'invalid',
        `Migration from save version ${version} did not produce a newer version.`,
      );
    }

    current = next;
    version = next.version;
  }

  return { ok: true, reason: null, data: current };
}

/** Serializes a save document after validating it. */
export function serializeSave(data) {
  const validation = validateSaveData(data);

  if (!validation.ok) {
    return validation;
  }

  return { ok: true, json: JSON.stringify(validation.data), data: validation.data };
}

/** Parses, migrates and validates a raw JSON save string. */
export function parseSave(raw) {
  if (raw === null || raw === undefined) {
    return failure('missing', 'No saved game was found.');
  }

  if (typeof raw !== 'string' || raw.trim() === '') {
    return failure('corrupt', 'The save data is empty or not text.');
  }

  let parsed;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return failure('corrupt', 'The save data is not valid JSON.');
  }

  const migrated = migrateSave(parsed);

  if (!migrated.ok) {
    return migrated;
  }

  return validateSaveData(migrated.data);
}

/**
 * Builds a compact, JSON-compatible save document from live gameplay systems.
 * Transient visuals are deliberately excluded.
 */
export function createSaveData({
  player,
  farm,
  inventory,
  economy,
  worldTime,
  settings = {},
  savedAt = new Date().toISOString(),
} = {}) {
  const sourcePlots = Array.isArray(farm)
    ? farm
    : Array.isArray(farm?.plots)
      ? farm.plots
      : [];

  return {
    version: SAVE_VERSION,
    savedAt,
    player: {
      x: round(player?.x ?? PLAYER_SPAWN.x, 4),
      z: round(player?.z ?? PLAYER_SPAWN.z, 4),
      heading: round(player?.heading ?? PLAYER_SPAWN.heading, 4),
      camera: {
        yaw: round(player?.camera?.yaw ?? 0, 4),
        pitch: round(player?.camera?.pitch ?? 0.9, 4),
        distance: round(player?.camera?.distance ?? 16.5, 4),
        userAdjustedZoom: Boolean(player?.camera?.userAdjustedZoom),
      },
    },
    farm: {
      plots: sourcePlots.map((plot) => ({
        id: plot.id,
        unlocked: Boolean(plot.unlocked),
        state: plot.state,
        moisture: round(plot.moisture ?? 0, 4),
        crop: plot.crop
          ? {
            cropId: plot.crop.cropId,
            growthSeconds: floorTo(plot.crop.growthSeconds ?? 0, 3),
          }
          : null,
        stageIndex: plot.stageIndex ?? 0,
        growthProgress: round(plot.growthProgress ?? 0, 4),
        dryNotified: Boolean(plot.dryNotified),
      })),
    },
    inventory: { ...(inventory ?? {}) },
    economy: { coins: economy?.coins ?? 0 },
    worldTime: {
      day: worldTime?.day ?? DAY_NIGHT_CONFIG.startDay,
      hour: round(worldTime?.hour ?? DAY_NIGHT_CONFIG.startHour, 6),
    },
    settings: { ...settings },
  };
}
