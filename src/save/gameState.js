import { DAY_NIGHT_CONFIG } from '../daynight/dayNightConfig.js';
import { WHEAT_SEED_ID } from '../economy/items.js';
import { ECONOMY_CONFIG } from '../economy/prices.js';
import { WHEAT } from '../farming/wheat.js';
import { createSaveData, validateSaveData } from './saveSchema.js';

/**
 * Captures the authoritative gameplay systems as plain save data. Transient
 * visuals, particles and toast messages are intentionally excluded.
 */
export function captureGameState({
  controller,
  cameraRig,
  farm,
  inventory,
  economy,
  dayNight,
  settings = {},
} = {}) {
  return createSaveData({
    player: {
      x: controller.state.x,
      z: controller.state.z,
      heading: controller.state.heading,
      camera: {
        yaw: cameraRig.desiredYaw,
        pitch: cameraRig.desiredPitch,
        distance: cameraRig.desiredDistance,
        userAdjustedZoom: cameraRig.userAdjustedZoom,
      },
    },
    farm: farm.getPlots(),
    inventory: inventory.getQuantities(),
    economy: { coins: economy.getBalance() },
    worldTime: { day: dayNight.day, hour: dayNight.hour },
    settings,
  });
}

/**
 * Restores validated save data into the live systems. Plot state is restored
 * first and atomically, so a rejected plot payload never leaves a half-loaded
 * farm behind.
 */
export function applyGameState(data, {
  controller,
  cameraRig,
  farm,
  inventory,
  economy,
  dayNight,
} = {}) {
  const validation = validateSaveData(data);

  if (!validation.ok) {
    return validation;
  }

  const { player, farm: farmData, inventory: items, economy: coins, worldTime, settings } =
    validation.data;

  const restored = farm.restorePlots(farmData.plots);

  if (!restored.ok) {
    return restored;
  }

  try {
    inventory.reset(items);
    economy.reset(coins.coins);
    dayNight.setTime(worldTime.hour, worldTime.day);
    controller.restore(player);
    cameraRig.restore(player.camera);
  } catch (error) {
    return {
      ok: false,
      reason: 'apply',
      message: `The save could not be applied: ${error.message}`,
      errors: [error.message],
    };
  }

  return {
    ok: true,
    data: validation.data,
    settings,
  };
}

/** Restores every gameplay system to its configured starting values. */
export function resetGameState({
  controller,
  cameraRig,
  farm,
  inventory,
  economy,
  dayNight,
} = {}) {
  economy.reset(ECONOMY_CONFIG.startingCoins);
  inventory.reset({ [WHEAT_SEED_ID]: WHEAT.startingSeeds });
  farm.reset();
  dayNight.setTime(DAY_NIGHT_CONFIG.startHour, DAY_NIGHT_CONFIG.startDay);
  controller.reset();
  cameraRig.reset();

  return { ok: true };
}
