import * as THREE from 'three';

/** Shared low-poly palette. */
export const COLORS = Object.freeze({
  grass: 0x6fae4a,
  grassLight: 0x83c05a,
  grassDark: 0x588f3d,
  moss: 0x6f8f4a,
  dirt: 0xb08a5f,
  dirtDark: 0x8f6a48,
  soil: 0x6b4b33,
  soilLocked: 0x8b7a58,
  furrow: 0x533824,
  wood: 0x8a5a34,
  woodLight: 0xb07a4b,
  woodDark: 0x5f3a22,
  barn: 0xa84535,
  barnDark: 0x823226,
  roof: 0x4d4b46,
  roofLight: 0x625f57,
  cream: 0xf0dfb6,
  window: 0xffe6a3,
  windowGlow: 0x8a5b1e,
  stone: 0x8b8f8a,
  stoneDark: 0x6f746f,
  hay: 0xd9b25f,
  leaf: 0x4f8f3f,
  leafLight: 0x6da84c,
  leafDark: 0x3f7635,
  cropGreen: 0x7fbf4d,
  cropStem: 0x9a8a44,
  cropGold: 0xe2bb5c,
  cropGoldDark: 0xc79a3f,
  seed: 0x6a4a2c,
  water: 0x63b7e6,
  metal: 0x4f5558,
  skyTop: 0x5fa8dd,
  skyHorizon: 0xd9eef7,
  cloud: 0xffffff,
  sun: 0xfff3c4,
});

const materialCache = new Map();

/** Cache flat-shaded Lambert materials by colour. */
export function flatMaterial(color) {
  if (!materialCache.has(color)) {
    materialCache.set(
      color,
      new THREE.MeshLambertMaterial({ color, flatShading: true }),
    );
  }

  return materialCache.get(color);
}

export const contactShadowMaterial = new THREE.MeshBasicMaterial({
  color: 0x17230f,
  transparent: true,
  opacity: 0.18,
  depthWrite: false,
});

export const windowMaterial = new THREE.MeshLambertMaterial({
  color: COLORS.window,
  emissive: COLORS.windowGlow,
  emissiveIntensity: 0.45,
  flatShading: true,
});

export const gableMaterial = new THREE.MeshLambertMaterial({
  color: COLORS.barn,
  flatShading: true,
  side: THREE.DoubleSide,
});
