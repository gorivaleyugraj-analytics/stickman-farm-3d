import { describe, expect, it } from 'vitest';

import { Game } from '../src/core/Game.js';
import { GROUND_COLOR, MAX_PIXEL_RATIO } from '../src/core/constants.js';
import { clamp, getPixelRatio } from '../src/core/math.js';

describe('Phase 0 smoke test', () => {
  it('exports the Game class', () => {
    expect(typeof Game).toBe('function');
  });

  it('defines a green ground colour', () => {
    expect(GROUND_COLOR).toBe(0x6fae4a);
  });

  it('clamps values into a range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-2, 0, 10)).toBe(0);
    expect(clamp(12, 0, 10)).toBe(10);
    expect(clamp(Number.NaN, 3, 10)).toBe(3);
  });

  it('caps the renderer pixel ratio for mobile performance', () => {
    expect(getPixelRatio(1, MAX_PIXEL_RATIO)).toBe(1);
    expect(getPixelRatio(3, MAX_PIXEL_RATIO)).toBe(MAX_PIXEL_RATIO);
    expect(getPixelRatio(undefined, MAX_PIXEL_RATIO)).toBe(1);
  });
});
