import * as THREE from 'three';

import { COLORS, flatMaterial } from './materials.js';
import {
  UNIT_CONE,
  UNIT_ICOSAHEDRON,
  createInstances,
} from './primitives.js';

const GRID = [-0.72, -0.24, 0.24, 0.72];

const SEED_GEOMETRY = new THREE.IcosahedronGeometry(0.045, 0);
const STALK_GEOMETRY = new THREE.CylinderGeometry(0.022, 0.034, 1, 4);
const HEAD_GEOMETRY = new THREE.CylinderGeometry(0.055, 0.024, 1, 4);

const MATERIALS = {
  seed: flatMaterial(COLORS.seed),
  green: flatMaterial(COLORS.cropGreen),
  leaf: flatMaterial(COLORS.leafLight),
  stem: flatMaterial(COLORS.cropStem),
  gold: flatMaterial(COLORS.cropGold),
  goldDark: flatMaterial(COLORS.cropGoldDark),
};

function jitter(index, salt) {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function fieldItems(callback) {
  const items = [];

  for (let row = 0; row < GRID.length; row += 1) {
    for (let column = 0; column < GRID.length; column += 1) {
      const index = row * GRID.length + column;
      items.push(
        callback({
          index,
          x: GRID[column] + (jitter(index, 1) - 0.5) * 0.05,
          z: GRID[row] + (jitter(index, 2) - 0.5) * 0.05,
          angle: jitter(index, 3) * Math.PI * 2,
          scale: 0.86 + jitter(index, 4) * 0.28,
        }),
      );
    }
  }

  return items;
}

/** Builds one low-poly wheat plant stage. All stages share geometry/material. */
function createSeedStage() {
  return createInstances(
    SEED_GEOMETRY,
    MATERIALS.seed,
    fieldItems(({ x, z, scale }) => ({
      x,
      y: 0.03,
      z,
      sx: scale,
      sy: scale * 0.7,
      sz: scale,
    })),
  );
}

function createSproutStage() {
  const items = [];

  fieldItems(({ index, x, z, angle, scale }) => {
    for (let blade = 0; blade < 2; blade += 1) {
      items.push({
        x: x + (blade === 0 ? -0.035 : 0.035),
        y: 0.14 * scale,
        z,
        sx: 0.03 * scale,
        sy: 0.28 * scale,
        sz: 0.03 * scale,
        ry: angle,
        rz: (blade === 0 ? 1 : -1) * (0.16 + jitter(index + blade, 5) * 0.2),
        color: blade === 0 ? COLORS.cropGreen : COLORS.leafLight,
      });
    }
  });

  const mesh = createInstances(UNIT_CONE, flatMaterial(0xffffff), items);
  mesh.instanceColor.needsUpdate = true;
  return mesh;
}

function createGrowingStage() {
  const stalks = [];
  const leaves = [];

  fieldItems(({ index, x, z, angle, scale }) => {
    const height = 0.62 * scale;

    stalks.push({ x, y: height / 2, z, sx: 1, sy: height, sz: 1 });

    for (let leaf = 0; leaf < 2; leaf += 1) {
      leaves.push({
        x: x + (leaf === 0 ? -0.09 : 0.09),
        y: height * (0.45 + leaf * 0.16),
        z,
        sx: 0.025,
        sy: 0.22 * scale,
        sz: 0.025,
        ry: angle,
        rz: (leaf === 0 ? 1 : -1) * (0.5 + jitter(index + leaf, 6) * 0.25),
        color: leaf === 0 ? COLORS.cropGreen : COLORS.leafLight,
      });
    }
  });

  const group = new THREE.Group();
  group.add(createInstances(STALK_GEOMETRY, MATERIALS.green, stalks));
  group.add(createInstances(UNIT_CONE, flatMaterial(0xffffff), leaves));
  return group;
}

function createMatureStage() {
  const stalks = [];
  const leaves = [];
  const heads = [];
  const awns = [];

  fieldItems(({ index, x, z, angle, scale }) => {
    const height = 0.86 * scale;

    stalks.push({ x, y: height / 2, z, sx: 1, sy: height, sz: 1 });
    heads.push({
      x,
      y: height + 0.1 * scale,
      z,
      sx: scale,
      sy: 0.22 * scale,
      sz: scale,
      ry: angle,
    });
    awns.push({
      x,
      y: height + 0.24 * scale,
      z,
      sx: 0.02,
      sy: 0.16 * scale,
      sz: 0.02,
      ry: angle,
    });

    for (let leaf = 0; leaf < 2; leaf += 1) {
      leaves.push({
        x: x + (leaf === 0 ? -0.1 : 0.1),
        y: height * (0.4 + leaf * 0.14),
        z,
        sx: 0.025,
        sy: 0.26 * scale,
        sz: 0.025,
        ry: angle,
        rz: (leaf === 0 ? 1 : -1) * (0.55 + jitter(index + leaf, 7) * 0.2),
        color: leaf === 0 ? COLORS.cropStem : COLORS.cropGoldDark,
      });
    }
  });

  const group = new THREE.Group();
  group.add(createInstances(STALK_GEOMETRY, MATERIALS.stem, stalks));
  group.add(createInstances(UNIT_CONE, flatMaterial(0xffffff), leaves));
  group.add(createInstances(HEAD_GEOMETRY, MATERIALS.gold, heads));
  group.add(createInstances(UNIT_CONE, MATERIALS.goldDark, awns));
  return group;
}

/**
 * One wheat crop view. Stage meshes are built once and only visibility and
 * scale change, so no geometry is allocated while the crop grows.
 */
export class CropView {
  constructor(config) {
    this.config = config;
    this.group = new THREE.Group();
    this.group.name = 'wheat-crop';
    this.signature = null;

    this.stageGroups = [
      createSeedStage(),
      createSproutStage(),
      createGrowingStage(),
      createMatureStage(),
    ];

    for (let i = 0; i < this.stageGroups.length; i += 1) {
      const stageGroup = this.stageGroups[i];
      stageGroup.visible = false;
      this.group.add(stageGroup);
    }

    this.group.visible = false;
  }

  setPosition(x, y, z) {
    this.group.position.set(x, y, z);
  }

  update(plot) {
    const hasCrop = Boolean(plot.crop) && plot.state !== 'locked';
    const stageIndex = hasCrop ? plot.stageIndex : -1;
    const signature = hasCrop ? stageIndex + 1 : 0;

    if (signature === this.signature) {
      return;
    }

    this.signature = signature;
    this.group.visible = hasCrop;

    for (let i = 0; i < this.stageGroups.length; i += 1) {
      const stageGroup = this.stageGroups[i];
      stageGroup.visible = hasCrop && i === stageIndex;

      if (stageGroup.visible) {
        const scale = this.config.stages[i]?.scale ?? 1;
        stageGroup.scale.setScalar(scale);
      }
    }
  }
}
