import { describe, expect, it } from 'vitest';

import {
  DayNightSystem,
  advanceTime,
  formatClock,
  getLightingAt,
  getPeriodAt,
  lerpColorHex,
  normalizeHour,
} from '../src/daynight/DayNightSystem.js';
import { DAY_NIGHT_CONFIG } from '../src/daynight/dayNightConfig.js';

describe('day/night time helpers', () => {
  it('normalizes hours into a single day', () => {
    expect(normalizeHour(8)).toBe(8);
    expect(normalizeHour(24)).toBe(0);
    expect(normalizeHour(25.5)).toBeCloseTo(1.5);
    expect(normalizeHour(-1)).toBe(23);
    expect(normalizeHour(-26)).toBe(22);
    expect(normalizeHour(Number.NaN)).toBe(0);
  });

  it('formats a 24-hour clock label', () => {
    expect(formatClock(8)).toBe('08:00');
    expect(formatClock(8.5)).toBe('08:30');
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(23.999)).toBe('23:59');
    expect(formatClock(24)).toBe('00:00');
  });

  it('selects the configured period at its boundaries', () => {
    expect(getPeriodAt(5).id).toBe('morning');
    expect(getPeriodAt(8.99).id).toBe('morning');
    expect(getPeriodAt(9).id).toBe('day');
    expect(getPeriodAt(16.99).id).toBe('day');
    expect(getPeriodAt(17).id).toBe('evening');
    expect(getPeriodAt(20.99).id).toBe('evening');
    expect(getPeriodAt(21).id).toBe('night');
    expect(getPeriodAt(23.5).id).toBe('night');
    expect(getPeriodAt(4.99).id).toBe('night');
  });

  it('advances a raw hour/day pair across midnight', () => {
    expect(advanceTime(8, 1, 0)).toEqual({ hour: 8, day: 1 });
    expect(advanceTime(8, 1, 240)).toEqual({ hour: 20, day: 1 });

    const rolled = advanceTime(20, 1, 240);

    expect(rolled.day).toBe(2);
    expect(rolled.hour).toBeCloseTo(8);
  });
});

describe('lighting interpolation', () => {
  it('matches the configured key exactly', () => {
    const noon = getLightingAt(12);

    expect(noon.ambientIntensity).toBeCloseTo(1.25);
    expect(noon.sunIntensity).toBeCloseTo(2.05);
    expect(noon.starOpacity).toBe(0);
    expect(noon.sunVisible).toBe(true);
    expect(noon.moonVisible).toBe(false);
  });

  it('blends sun intensity smoothly between keys', () => {
    // Between 05:30 (0.5) and 07:00 (1.6) at 06:00.
    const dawn = getLightingAt(6);

    expect(dawn.sunIntensity).toBeCloseTo(0.5 + (1.6 - 0.5) / 3, 5);
  });

  it('interpolates sky colours between keys', () => {
    const from = DAY_NIGHT_CONFIG.lightingKeys.find((key) => key.hour === 17.5);
    const to = DAY_NIGHT_CONFIG.lightingKeys.find((key) => key.hour === 19);
    const lighting = getLightingAt(18.25);

    expect(lighting.skyTop).toBe(lerpColorHex(from.skyTop, to.skyTop, 0.5));
    expect(lighting.skyHorizon).toBe(
      lerpColorHex(from.skyHorizon, to.skyHorizon, 0.5),
    );
    expect(lighting.fog).toBe(lerpColorHex(from.fog, to.fog, 0.5));
  });

  it('shows the moon and stars at midnight', () => {
    const midnight = getLightingAt(0);

    expect(midnight.sunIntensity).toBe(0);
    expect(midnight.moonIntensity).toBeCloseTo(0.55);
    expect(midnight.starOpacity).toBeCloseTo(0.9);
    expect(midnight.sunVisible).toBe(false);
    expect(midnight.moonVisible).toBe(true);
  });

  it('keeps the farm lit at night', () => {
    const midnight = getLightingAt(0);

    expect(midnight.ambientIntensity).toBeGreaterThan(0.3);
    expect(midnight.moonIntensity).toBeGreaterThan(0.4);
    expect(midnight.windowGlow).toBeGreaterThan(0.5);
  });

  it('moves the sun and moon across the sky', () => {
    const morning = getLightingAt(8);
    const afternoon = getLightingAt(15);
    const midnight = getLightingAt(0);

    expect(morning.sunX).toBeGreaterThan(0);
    expect(afternoon.sunX).toBeLessThan(morning.sunX);
    expect(morning.sunY).toBeGreaterThan(0);
    expect(midnight.moonY).toBeGreaterThan(0);
  });

  it('changes smoothly across the whole day', () => {
    let previous = getLightingAt(0);
    let maxIntensityJump = 0;
    let maxChannelJump = 0;

    for (let hour = 0.05; hour <= 24; hour += 0.05) {
      const current = getLightingAt(hour);

      maxIntensityJump = Math.max(
        maxIntensityJump,
        Math.abs(current.ambientIntensity - previous.ambientIntensity),
        Math.abs(current.sunIntensity - previous.sunIntensity),
        Math.abs(current.moonIntensity - previous.moonIntensity),
        Math.abs(current.starOpacity - previous.starOpacity),
      );

      for (const channel of ['skyTop', 'skyHorizon', 'fog', 'cloud']) {
        const a = previous[channel];
        const b = current[channel];

        maxChannelJump = Math.max(
          maxChannelJump,
          Math.abs(((a >> 16) & 0xff) - ((b >> 16) & 0xff)),
          Math.abs(((a >> 8) & 0xff) - ((b >> 8) & 0xff)),
          Math.abs((a & 0xff) - (b & 0xff)),
        );
      }

      previous = current;
    }

    expect(maxIntensityJump).toBeLessThan(0.05);
    expect(maxChannelJump).toBeLessThan(12);
  });

  it('writes into a reusable output object', () => {
    const out = {};
    const returned = getLightingAt(12, DAY_NIGHT_CONFIG, out);

    expect(returned).toBe(out);
    expect(out.hour).toBe(12);
  });
});

describe('DayNightSystem', () => {
  it('starts at 08:00 on day 1 in the morning', () => {
    const system = new DayNightSystem();

    expect(system.hour).toBe(8);
    expect(system.day).toBe(1);
    expect(system.period.id).toBe('morning');
    expect(system.getClockLabel()).toBe('08:00');
    expect(system.getLighting().sunVisible).toBe(true);
  });

  it('advances one in-game hour every 20 real seconds by default', () => {
    const system = new DayNightSystem();

    system.update(21);
    expect(system.hour).toBeCloseTo(9.05);
    expect(system.period.id).toBe('day');

    system.update(160);
    expect(system.hour).toBeCloseTo(17.05);
    expect(system.period.id).toBe('evening');
  });

  it('rolls over to the next day after midnight', () => {
    const system = new DayNightSystem();
    system.setTime(23.5);

    system.update(30);

    expect(system.day).toBe(2);
    expect(system.hour).toBeCloseTo(1);
    expect(system.period.id).toBe('night');
  });

  it('completes a full day in the configured real duration', () => {
    const system = new DayNightSystem();

    system.update(DAY_NIGHT_CONFIG.dayLengthSeconds);

    expect(system.day).toBe(2);
    expect(system.hour).toBeCloseTo(8);
  });

  it('is frame-rate independent', () => {
    const single = new DayNightSystem();
    const stepped = new DayNightSystem();

    single.update(173.25);

    for (let i = 0; i < 693; i += 1) {
      stepped.update(0.25);
    }

    expect(stepped.hour).toBeCloseTo(single.hour, 6);
    expect(stepped.day).toBe(single.day);
    expect(stepped.getLighting().ambientIntensity).toBeCloseTo(
      single.getLighting().ambientIntensity,
      6,
    );
  });

  it('ignores zero, negative and invalid deltas', () => {
    const system = new DayNightSystem();

    system.update(0);
    system.update(-5);
    system.update(Number.NaN);
    system.update(undefined);

    expect(system.hour).toBe(8);
    expect(system.day).toBe(1);
  });

  it('sets the time and period explicitly', () => {
    const system = new DayNightSystem();

    system.setTime(21.5, 4);

    expect(system.hour).toBe(21.5);
    expect(system.day).toBe(4);
    expect(system.period.id).toBe('night');
    expect(system.getLighting().moonVisible).toBe(true);

    system.setTime(-2, 0);

    expect(system.hour).toBe(22);
    expect(system.day).toBe(1);
  });

  it('reuses one lighting object instead of allocating per frame', () => {
    const system = new DayNightSystem();
    const first = system.getLighting();

    system.update(5);

    expect(system.getLighting()).toBe(first);
  });

  it('supports a custom configuration', () => {
    const config = {
      ...DAY_NIGHT_CONFIG,
      dayLengthSeconds: 60,
      startHour: 6,
      startDay: 3,
    };
    const system = new DayNightSystem({ config });

    expect(system.hour).toBe(6);
    expect(system.day).toBe(3);
    expect(system.period.id).toBe('morning');

    system.update(60);

    expect(system.hour).toBeCloseTo(6);
    expect(system.day).toBe(4);
  });

  it('rejects invalid configurations', () => {
    expect(
      () =>
        new DayNightSystem({
          config: { ...DAY_NIGHT_CONFIG, dayLengthSeconds: 0 },
        }),
    ).toThrow();

    expect(
      () =>
        new DayNightSystem({
          config: { ...DAY_NIGHT_CONFIG, startHour: 24 },
        }),
    ).toThrow();

    expect(
      () =>
        new DayNightSystem({
          config: { ...DAY_NIGHT_CONFIG, periods: [] },
        }),
    ).toThrow();

    expect(
      () =>
        new DayNightSystem({
          config: {
            ...DAY_NIGHT_CONFIG,
            lightingKeys: [...DAY_NIGHT_CONFIG.lightingKeys].reverse(),
          },
        }),
    ).toThrow();

    expect(
      () =>
        new DayNightSystem({
          config: {
            ...DAY_NIGHT_CONFIG,
            lightingKeys: DAY_NIGHT_CONFIG.lightingKeys.slice(1),
          },
        }),
    ).toThrow();
  });
});
